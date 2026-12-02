-- A customer who came back from the bank page without a decline has most likely paid, even when
-- the bank's confirmation has not reached us. Such a payment must not be silently auto-failed:
-- it goes to an admin as "needs review" (with a notification) to be checked against the bank.
-- Payments nobody came back from (abandoned bank pages) still expire as before.
CREATE OR REPLACE FUNCTION public.expire_stale_online_payments(p_minutes integer DEFAULT 20)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_flagged record;
BEGIN
  FOR v_flagged IN
    UPDATE public.payments p
    SET needs_review = true,
        review_reason = 'returned_from_bank_unconfirmed',
        review_flagged_at = now(),
        notes = COALESCE(p.notes, '') || ' | Customer returned from bank, no confirmation yet — check the bank portal'
    WHERE p.status = 'pending'::payment_status
      AND p.payment_method = 'online'::payment_method
      AND NOT p.needs_review
      AND p.created_at < now() - make_interval(mins => GREATEST(1, p_minutes))
      AND EXISTS (
        SELECT 1 FROM public.security_audit_logs a
        WHERE a.record_id = p.id
          AND a.action_type = 'alinma_bank_check'
          AND a.details->>'source' = 'return_page'
      )
    RETURNING p.id, p.amount
  LOOP
    INSERT INTO public.notifications (user_id, title, title_ar, message, message_ar, type, link)
    SELECT r.user_id,
           'Payment needs a bank check',
           'دفعة بحاجة لمراجعة',
           'A student came back from the bank page (' || v_flagged.amount || ' SAR) but the bank has not confirmed it. Check the bank portal, then confirm or reject it.',
           'طالب رجع من صفحة البنك (' || v_flagged.amount || ' ر.س) لكن البنك لم يرسل التأكيد. تحقّق من بوابة البنك ثم أكّد الدفعة أو ارفضها.',
           'warning',
           '/admin?tab=payments'
    FROM public.user_roles r
    WHERE r.role = 'admin'::user_role;
  END LOOP;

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
