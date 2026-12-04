-- ====================================================================
-- Monthly installments: reminders before a paid month ends, a notice when it ends,
-- and an admin action to extend a student's current month (grace period).
--
-- Access itself already stops at the end of the paid month (enrollments.expires_at,
-- checked by user_has_course_access and the lesson/video gates); this adds the messages
-- around it and the admin tooling.
-- ====================================================================

ALTER TABLE public.monthly_installments
  ADD COLUMN IF NOT EXISTS due_reminder_for timestamptz,
  ADD COLUMN IF NOT EXISTS expired_notice_for timestamptz;

COMMENT ON COLUMN public.monthly_installments.due_reminder_for IS
  'current_period_end the "your month ends soon" reminder was sent for (one reminder per month).';
COMMENT ON COLUMN public.monthly_installments.expired_notice_for IS
  'current_period_end the "your month ended" notice was sent for (one notice per month).';

CREATE OR REPLACE FUNCTION public.notify_installment_deadlines()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_sent integer := 0;
  v_title text;
  v_title_ar text;
BEGIN
  -- 1) The paid month ends within 3 days
  FOR r IN
    UPDATE public.monthly_installments mi
    SET due_reminder_for = mi.current_period_end
    FROM public.courses c
    WHERE c.id = mi.course_id
      AND mi.status = 'active'
      AND mi.months_paid < mi.total_months
      AND mi.current_period_end IS NOT NULL
      AND mi.current_period_end > now()
      AND mi.current_period_end <= now() + interval '3 days'
      AND mi.due_reminder_for IS DISTINCT FROM mi.current_period_end
    RETURNING mi.user_id, mi.course_id, mi.months_paid, mi.total_months, mi.monthly_amount,
              mi.current_period_end, c.title, c.title_ar
  LOOP
    INSERT INTO public.notifications (user_id, title, title_ar, message, message_ar, type, link)
    VALUES (
      r.user_id,
      'Your installment month ends soon',
      'شهر القسط ينتهي قريباً',
      'Your access to "' || COALESCE(r.title, r.title_ar, 'your course') || '" ends on '
        || to_char(r.current_period_end AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI')
        || '. Pay month ' || (r.months_paid + 1) || ' of ' || r.total_months || ' (' || r.monthly_amount || ' SAR) to keep studying.',
      'ينتهي وصولك لدورة «' || COALESCE(r.title_ar, r.title, 'دورتك') || '» بتاريخ '
        || to_char(r.current_period_end AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI')
        || '. ادفع القسط ' || (r.months_paid + 1) || ' من ' || r.total_months || ' (' || r.monthly_amount || ' ر.س) حتى لا تتوقف الدورة.',
      'warning',
      '/checkout/' || r.course_id
    );
    v_sent := v_sent + 1;
  END LOOP;

  -- 2) The paid month has ended: the course is paused until the next payment
  FOR r IN
    UPDATE public.monthly_installments mi
    SET expired_notice_for = mi.current_period_end
    FROM public.courses c
    WHERE c.id = mi.course_id
      AND mi.status = 'active'
      AND mi.months_paid < mi.total_months
      AND mi.current_period_end IS NOT NULL
      AND mi.current_period_end <= now()
      -- only months that ended recently; older ones were before this feature
      AND mi.current_period_end > now() - interval '2 days'
      AND mi.expired_notice_for IS DISTINCT FROM mi.current_period_end
    RETURNING mi.user_id, mi.course_id, mi.months_paid, mi.total_months, mi.monthly_amount,
              mi.current_period_end, c.title, c.title_ar
  LOOP
    INSERT INTO public.notifications (user_id, title, title_ar, message, message_ar, type, link)
    VALUES (
      r.user_id,
      'Course paused: next installment due',
      'توقفت الدورة: القسط التالي مستحق',
      'Your paid month for "' || COALESCE(r.title, r.title_ar, 'your course') || '" has ended. Pay month '
        || (r.months_paid + 1) || ' of ' || r.total_months || ' (' || r.monthly_amount || ' SAR) to continue.',
      'انتهى الشهر المدفوع لدورة «' || COALESCE(r.title_ar, r.title, 'دورتك') || '». ادفع القسط '
        || (r.months_paid + 1) || ' من ' || r.total_months || ' (' || r.monthly_amount || ' ر.س) لتكمل.',
      'error',
      '/checkout/' || r.course_id
    );
    v_sent := v_sent + 1;
  END LOOP;

  RETURN v_sent;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_installment_deadlines() FROM PUBLIC, anon, authenticated;

-- Admin: extend the current month of an installment plan by a number of days.
CREATE OR REPLACE FUNCTION public.admin_extend_installment(p_plan_id uuid, p_days integer, p_reason text DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.monthly_installments;
  v_new_end timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::user_role) THEN
    RAISE EXCEPTION 'Only admins can extend installments' USING ERRCODE = '42501';
  END IF;
  IF p_days IS NULL OR p_days < 1 OR p_days > 60 THEN
    RAISE EXCEPTION 'Extension must be between 1 and 60 days' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_plan FROM public.monthly_installments WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Installment plan not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_plan.status = 'completed' OR v_plan.current_period_end IS NULL THEN
    RAISE EXCEPTION 'This plan is fully paid; access is already permanent' USING ERRCODE = '22023';
  END IF;

  -- Extending an already-ended month counts from now, so the student really gets p_days.
  v_new_end := GREATEST(v_plan.current_period_end, now()) + make_interval(days => p_days);

  UPDATE public.monthly_installments
  SET current_period_end = v_new_end, updated_at = now()
  WHERE id = p_plan_id;

  UPDATE public.enrollments
  SET expires_at = v_new_end, status = 'active'
  WHERE user_id = v_plan.user_id AND course_id = v_plan.course_id;

  INSERT INTO public.security_audit_logs (user_id, action_type, table_name, record_id, details)
  VALUES (auth.uid(), 'installment_extended', 'monthly_installments', p_plan_id,
          jsonb_build_object('days', p_days, 'reason', p_reason,
                             'old_end', v_plan.current_period_end, 'new_end', v_new_end,
                             'student', v_plan.user_id, 'course', v_plan.course_id));

  INSERT INTO public.notifications (user_id, title, title_ar, message, message_ar, type, link)
  VALUES (v_plan.user_id, 'Access extended', 'تم تمديد وصولك',
          'Your access was extended until ' || to_char(v_new_end AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') || '.',
          'تم تمديد وصولك للدورة حتى ' || to_char(v_new_end AT TIME ZONE 'Asia/Riyadh', 'YYYY-MM-DD') || '.',
          'success', '/courses/' || v_plan.course_id);

  RETURN v_new_end;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_extend_installment(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_extend_installment(uuid, integer, text) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-installment-deadlines') THEN
    PERFORM cron.unschedule('notify-installment-deadlines');
  END IF;
  PERFORM cron.schedule('notify-installment-deadlines', '7 * * * *', 'SELECT public.notify_installment_deadlines();');
END;
$$;
