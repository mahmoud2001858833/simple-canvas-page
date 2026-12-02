-- ====================================================================
-- Follow-up to 20260914120000 (teacher lifecycle), 20260916220000 (bundles)
-- and 20260917050000 (course community).
--
-- 1. ensure_bundle_course() was SECURITY DEFINER and executable by anon, so anyone
--    could create or overwrite any course row (price, title, approval). Only admins
--    may call it now.
-- 2. Security-definer helpers get a fixed search_path.
-- 3. A teacher may write their own bank / payout rows, but only an admin can mark a
--    bank account as verified or settle a payout agreement.
-- 4. The onboarding seed pointed its three "videos" at a placeholder YouTube link;
--    they now point at the platform's real guides (same as the app's defaults).
-- ====================================================================

-- 1) Admin-only bundle → course mirror
CREATE OR REPLACE FUNCTION public.ensure_bundle_course(
  p_bundle_id uuid,
  p_title text,
  p_title_ar text DEFAULT NULL,
  p_price numeric DEFAULT 0,
  p_original_price numeric DEFAULT NULL,
  p_thumbnail_url text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::user_role) THEN
    RAISE EXCEPTION 'Only admins can manage bundles' USING ERRCODE = '42501';
  END IF;

  -- Never turn an ordinary course into a bundle.
  IF EXISTS (SELECT 1 FROM public.courses WHERE id = p_bundle_id AND category IS DISTINCT FROM 'bundle') THEN
    RAISE EXCEPTION 'A course with this id already exists' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.courses (
    id, title, title_ar, description, description_ar, price, original_price, thumbnail_url,
    category, is_active, is_approved, approval_status, monthly_installment_enabled, monthly_installment_months
  ) VALUES (
    p_bundle_id,
    p_title,
    COALESCE(p_title_ar, p_title),
    'باقة دورات شاملة: ' || COALESCE(p_title_ar, p_title),
    'باقة دورات شاملة: ' || COALESCE(p_title_ar, p_title),
    p_price,
    COALESCE(p_original_price, p_price),
    p_thumbnail_url,
    'bundle', true, true, 'approved', true, 3
  )
  ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    title_ar = EXCLUDED.title_ar,
    price = EXCLUDED.price,
    original_price = EXCLUDED.original_price,
    thumbnail_url = COALESCE(EXCLUDED.thumbnail_url, courses.thumbnail_url),
    is_active = true,
    is_approved = true,
    approval_status = 'approved',
    monthly_installment_enabled = true,
    monthly_installment_months = 3;

  RETURN json_build_object('success', true, 'course_id', p_bundle_id);
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_bundle_course(uuid, text, text, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_bundle_course(uuid, text, text, numeric, numeric, text) TO authenticated, service_role;

-- 2) Fixed search_path on security-definer helpers
ALTER FUNCTION public.is_admin() SET search_path = public;
ALTER FUNCTION public.is_user_course_participant(uuid, uuid) SET search_path = public;

-- 3) Only admins verify bank accounts and settle payout agreements
CREATE OR REPLACE FUNCTION public.guard_teacher_bank_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.verified_by_admin := false;
  ELSE
    -- Changing the account details drops the verification; it can never be self-granted.
    IF NEW.iban IS DISTINCT FROM OLD.iban OR NEW.account_number IS DISTINCT FROM OLD.account_number THEN
      NEW.verified_by_admin := false;
    ELSE
      NEW.verified_by_admin := OLD.verified_by_admin;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_teacher_bank_writes ON public.teacher_bank_details;
CREATE TRIGGER trg_guard_teacher_bank_writes
BEFORE INSERT OR UPDATE ON public.teacher_bank_details
FOR EACH ROW EXECUTE FUNCTION public.guard_teacher_bank_writes();

CREATE OR REPLACE FUNCTION public.guard_teacher_payout_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.agreed_type := NULL;
    NEW.status := 'pending_review';
  ELSE
    NEW.agreed_type := OLD.agreed_type;
    -- A teacher can (re)request or negotiate, but not settle or fake an admin offer.
    IF NEW.status IN ('agreed', 'offer_sent') AND NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.status := OLD.status;
    END IF;
    -- Once agreed, the agreed numbers are frozen for the teacher.
    IF OLD.status = 'agreed' THEN
      NEW.status := OLD.status;
      NEW.fixed_amount := OLD.fixed_amount;
      NEW.percentage_rate := OLD.percentage_rate;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_teacher_payout_writes ON public.teacher_payout_settings;
CREATE TRIGGER trg_guard_teacher_payout_writes
BEFORE INSERT OR UPDATE ON public.teacher_payout_settings
FOR EACH ROW EXECUTE FUNCTION public.guard_teacher_payout_writes();

-- 4) Real guides instead of the placeholder video links
UPDATE public.admin_onboarding_resources SET
  title = 'المعايير الأكاديمية وهندسة المقررات في جسوركم',
  description = 'دليل أكاديمي معتمد يشرح معايير اعتماد المحتوى الجامعي، أسلوب بناء المحاضرات التفاعلية، وتنظيم الوحدات الدراسية والاختبارات.',
  url = '/وثيقة_الاعتماد_الفني_للفيلم_الرسمي_جسوركم.pdf',
  updated_at = now()
WHERE type = 'video' AND order_index = 1 AND url LIKE '%dQw4w9WgXcQ%';

UPDATE public.admin_onboarding_resources SET
  title = 'الدليل الفني لتجهيز استوديو التسجيل وهندسة الصوت النقي',
  description = 'إرشادات عملية لضبط الميكروفون الموجه الاحترافي، عزل الصدى والتشويش، وضبط زوايا الإضاءة لدقة 1080p بمستوى تقني رفيع.',
  url = '/docs/studio-setup-guide.pdf',
  updated_at = now()
WHERE type = 'video' AND order_index = 2 AND url LIKE '%dQw4w9WgXcQ%';

UPDATE public.admin_onboarding_resources SET
  url = '/templates/josoorcom-lecture-template.pptx',
  updated_at = now()
WHERE type = 'video' AND order_index = 3 AND url LIKE '%dQw4w9WgXcQ%';
