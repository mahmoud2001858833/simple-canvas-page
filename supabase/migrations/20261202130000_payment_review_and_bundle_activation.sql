-- ====================================================================
-- Payment hardening that keeps real payments working.
--
-- 1. "Under review" state: a payment whose success could not be proven (unsigned bank
--    notification, amount mismatch, unsigned return page) is NOT activated and NOT
--    expired; it waits for an admin, who approves it in the payments screen.
-- 2. Bundle activation moves into the database (like single courses), so a bundle is
--    unlocked however its payment becomes paid: bank notification, return page or admin.
-- 3. A failed payment gives its coupon back; a refunded bundle closes its courses.
-- 4. Coupon codes are no longer readable by everyone (validation runs through
--    validate_coupon, which is SECURITY DEFINER).
-- 5. Students can only record a *pending* bundle purchase, and community access needs
--    an active enrollment.
-- ====================================================================

-- 1) Review state -----------------------------------------------------
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS review_reason text;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS review_flagged_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_payments_needs_review ON public.payments (needs_review) WHERE needs_review;

-- Only the server (no auth.uid) or an admin may put a payment under review.
CREATE OR REPLACE FUNCTION public.guard_payment_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR pg_trigger_depth() > 1
     OR public.has_role(auth.uid(), 'admin'::user_role) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.needs_review := false;
    NEW.review_reason := NULL;
    NEW.review_flagged_at := NULL;
  ELSIF NEW.needs_review AND NOT OLD.needs_review THEN
    RAISE EXCEPTION 'Only the payment gateway or an admin can flag a payment for review'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_payment_review ON public.payments;
CREATE TRIGGER trg_guard_payment_review
BEFORE INSERT OR UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.guard_payment_review();

-- A payment that leaves "pending" (paid / failed / refunded) is no longer under review.
CREATE OR REPLACE FUNCTION public.clear_payment_review()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'pending'::payment_status THEN
    NEW.needs_review := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clear_payment_review ON public.payments;
CREATE TRIGGER trg_clear_payment_review
BEFORE UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.clear_payment_review();

-- Payments under review are never auto-failed.
CREATE OR REPLACE FUNCTION public.expire_stale_online_payments(p_minutes integer DEFAULT 20)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.payments
  SET status = 'failed'::payment_status,
      notes = COALESCE(notes, '') || ' | Auto-failed: no confirmation from gateway'
  WHERE status = 'pending'::payment_status
    AND payment_method = 'online'::payment_method
    AND NOT needs_review
    AND created_at < now() - make_interval(mins => GREATEST(1, p_minutes));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 2) Bundle activation + custom request progress on paid ------------------
CREATE OR REPLACE FUNCTION public.finalize_paid_bundle_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bundle uuid;
  v_course uuid;
BEGIN
  IF NEW.status <> 'paid'::payment_status THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'paid'::payment_status THEN
    RETURN NEW;
  END IF;

  IF NEW.request_id IS NOT NULL THEN
    UPDATE public.custom_course_requests
    SET status = 'in_progress'
    WHERE id = NEW.request_id AND status = 'pending';
  END IF;

  IF NEW.course_id IS NOT NULL OR NEW.installment_plan IS NULL THEN
    RETURN NEW;
  END IF;

  BEGIN
    v_bundle := NULLIF(NEW.installment_plan->>'bundle_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_bundle := NULL;
  END;
  IF v_bundle IS NULL THEN
    RETURN NEW;
  END IF;

  FOR v_course IN SELECT course_id FROM public.bundle_courses WHERE bundle_id = v_bundle LOOP
    INSERT INTO public.enrollments (user_id, course_id, status, paid_percentage)
    VALUES (NEW.user_id, v_course, 'active', 100)
    ON CONFLICT (user_id, course_id) DO UPDATE
      SET status = 'active',
          paid_percentage = GREATEST(COALESCE(public.enrollments.paid_percentage, 0), 100);
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM public.bundle_purchases WHERE payment_id = NEW.id) THEN
    INSERT INTO public.bundle_purchases (bundle_id, user_id, payment_id, amount_paid, status, purchased_at)
    VALUES (v_bundle, NEW.user_id, NEW.id, COALESCE(NEW.amount, 0), 'active', now());
  ELSE
    UPDATE public.bundle_purchases SET status = 'active' WHERE payment_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_finalize_paid_bundle_payment ON public.payments;
CREATE TRIGGER trg_finalize_paid_bundle_payment
AFTER INSERT OR UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.finalize_paid_bundle_payment();

-- 3a) A failed payment returns its reserved coupon use ----------------------
CREATE OR REPLACE FUNCTION public.release_coupon_on_failed_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usage RECORD;
BEGIN
  IF NEW.status = 'failed'::payment_status AND OLD.status IS DISTINCT FROM 'failed'::payment_status THEN
    FOR v_usage IN SELECT * FROM public.coupon_usage WHERE payment_id = NEW.id LOOP
      UPDATE public.coupons
      SET current_uses = GREATEST(0, COALESCE(current_uses, 1) - 1)
      WHERE id = v_usage.coupon_id;
      DELETE FROM public.coupon_usage WHERE id = v_usage.id;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_release_coupon_on_failed_payment ON public.payments;
CREATE TRIGGER trg_release_coupon_on_failed_payment
AFTER UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.release_coupon_on_failed_payment();

-- 3b) A refunded bundle closes its courses (unless paid for another way) ---
CREATE OR REPLACE FUNCTION public.revoke_bundle_on_refund()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bundle uuid;
  v_course uuid;
BEGIN
  IF NOT (NEW.status = 'refunded'::payment_status AND OLD.status IS DISTINCT FROM 'refunded'::payment_status) THEN
    RETURN NEW;
  END IF;
  IF NEW.course_id IS NOT NULL OR NEW.installment_plan IS NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    v_bundle := NULLIF(NEW.installment_plan->>'bundle_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_bundle := NULL;
  END;
  IF v_bundle IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.bundle_purchases SET status = 'refunded' WHERE payment_id = NEW.id;

  FOR v_course IN SELECT course_id FROM public.bundle_courses WHERE bundle_id = v_bundle LOOP
    -- Keep access that was paid for separately or through another active bundle.
    IF NOT EXISTS (
         SELECT 1 FROM public.payments p
         WHERE p.user_id = NEW.user_id AND p.course_id = v_course AND p.status = 'paid'
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.bundle_purchases bp
         JOIN public.bundle_courses bc ON bc.bundle_id = bp.bundle_id
         WHERE bp.user_id = NEW.user_id AND bc.course_id = v_course
           AND bp.payment_id IS DISTINCT FROM NEW.id
           AND bp.status IN ('paid', 'completed', 'active')
       ) THEN
      UPDATE public.enrollments
      SET status = 'refunded', paid_percentage = 0
      WHERE user_id = NEW.user_id AND course_id = v_course;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_revoke_bundle_on_refund ON public.payments;
CREATE TRIGGER trg_revoke_bundle_on_refund
AFTER UPDATE OF status ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.revoke_bundle_on_refund();

-- 4) Coupon codes are private ------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view active coupons" ON public.coupons;

-- 5) Students can only record a pending bundle purchase ----------------------
DROP POLICY IF EXISTS "Users can insert own purchases" ON public.bundle_purchases;
CREATE POLICY "Users can insert own purchases"
ON public.bundle_purchases FOR INSERT
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::user_role)
  OR (user_id = auth.uid() AND status = 'pending')
);

-- Community access needs an active (paid or free) enrollment.
CREATE OR REPLACE FUNCTION public.is_user_course_participant(p_course_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = p_user_id AND role::text = 'admin') THEN
    RETURN true;
  END IF;
  IF EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND instructor_id = p_user_id) THEN
    RETURN true;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE course_id = p_course_id AND user_id = p_user_id AND status = 'active'
  );
END;
$$;

-- 6) The return-page confirmation only opens what was paid for ------------------
-- It used to open EVERY platform course for any paid payment marked as a bundle.
-- Now a bundle opens its own bundle_courses (same as finalize_paid_bundle_payment),
-- and a course payment opens that course at the paid percentage.
CREATE OR REPLACE FUNCTION public.confirm_payment_on_return(p_payment_id uuid, p_order_id text DEFAULT NULL::text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_payment record;
  v_pct numeric := 100;
  v_bundle uuid;
  v_course uuid;
BEGIN
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Payment record not found');
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> v_payment.user_id
     AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin') THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  IF p_order_id IS NOT NULL AND p_order_id <> '' AND v_payment.transaction_id IS NOT NULL
     AND v_payment.transaction_id <> p_order_id THEN
    RETURN json_build_object('success', false, 'error', 'Order ID mismatch');
  END IF;

  -- The gateway (or an admin) decides, not the browser.
  IF v_payment.status <> 'paid'::payment_status THEN
    RETURN json_build_object(
      'success', false,
      'status', v_payment.status::text,
      'needs_review', COALESCE(v_payment.needs_review, false),
      'error', 'Payment has not been confirmed by the gateway'
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.security_audit_logs
    WHERE record_id = v_payment.id AND action_type = 'payment_confirmed_return_receipt'
  ) THEN
    RETURN json_build_object('success', true, 'payment_id', p_payment_id, 'status', 'paid', 'already_processed', true);
  END IF;

  PERFORM set_config('app.payment_trusted_write', 'on', true);

  IF v_payment.course_id IS NOT NULL THEN
    -- One course (also one course of a bank-transfer bundle).
    IF v_payment.installment_plan IS NOT NULL AND (v_payment.installment_plan ? 'new_paid_percentage') THEN
      v_pct := LEAST(100, GREATEST(0, COALESCE((v_payment.installment_plan->>'new_paid_percentage')::numeric, 100)));
    END IF;
    IF EXISTS (SELECT 1 FROM public.course_bundles WHERE id = v_payment.course_id) THEN
      v_bundle := v_payment.course_id;
    ELSE
      INSERT INTO public.enrollments (user_id, course_id, status, paid_percentage, enrolled_at)
      VALUES (v_payment.user_id, v_payment.course_id, 'active', v_pct, now())
      ON CONFLICT (user_id, course_id) DO UPDATE
        SET status = 'active',
            paid_percentage = GREATEST(COALESCE(public.enrollments.paid_percentage, 0), v_pct);
    END IF;
  ELSIF v_payment.installment_plan IS NOT NULL THEN
    BEGIN
      v_bundle := NULLIF(v_payment.installment_plan->>'bundle_id', '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_bundle := NULL;
    END;
  END IF;

  IF v_bundle IS NOT NULL THEN
    FOR v_course IN SELECT course_id FROM public.bundle_courses WHERE bundle_id = v_bundle LOOP
      INSERT INTO public.enrollments (user_id, course_id, status, paid_percentage, enrolled_at)
      VALUES (v_payment.user_id, v_course, 'active', 100, now())
      ON CONFLICT (user_id, course_id) DO UPDATE
        SET status = 'active',
            paid_percentage = GREATEST(COALESCE(public.enrollments.paid_percentage, 0), 100);
    END LOOP;
  END IF;

  INSERT INTO public.notifications (user_id, title, title_ar, message, message_ar, type, link)
  VALUES (
    v_payment.user_id,
    'Payment Confirmed',
    'تم تأكيد الدفع وتفعيل الدورة',
    'Your payment has been confirmed and your courses are active.',
    'تم تأكيد دفعتك وتفعيل دوراتك بنجاح. يمكنك بدء التعلم الآن.',
    'success',
    CASE WHEN v_payment.course_id IS NOT NULL AND v_bundle IS NULL
         THEN '/courses/' || v_payment.course_id::text
         ELSE '/dashboard/student?tab=courses' END
  );

  INSERT INTO public.security_audit_logs (user_id, action_type, table_name, record_id, details)
  VALUES (v_payment.user_id, 'payment_confirmed_return_receipt', 'payments', v_payment.id,
          jsonb_build_object('order_id', p_order_id, 'status', 'paid', 'bundle_id', v_bundle));

  PERFORM set_config('app.payment_trusted_write', 'off', true);

  RETURN json_build_object('success', true, 'payment_id', p_payment_id, 'status', 'paid', 'is_bundle', v_bundle IS NOT NULL);
END;
$function$;
