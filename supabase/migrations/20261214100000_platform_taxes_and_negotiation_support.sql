-- ====================================================================
-- Migration: Dynamic Platform Taxes & Teacher Negotiation Acceptance
-- ====================================================================

-- 1. Seed platform_taxes setting if it does not exist
INSERT INTO public.platform_settings (key, value)
SELECT 'platform_taxes', '[]'
WHERE NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'platform_taxes');

-- 2. Allow authenticated/public clients (including teachers in negotiation room)
--    to read non-sensitive platform_taxes alongside existing public settings
DROP POLICY IF EXISTS "Public can read non-sensitive settings" ON public.platform_settings;

CREATE POLICY "Public can read non-sensitive settings" ON public.platform_settings
FOR SELECT USING (
  (key = ANY (ARRAY[
    'instructor_intro_video_url'::text,
    'instructor_policies'::text,
    'instructor_policies_ar'::text,
    'site_name'::text,
    'site_name_ar'::text,
    'support_email'::text,
    'allow_registration'::text,
    'maintenance_mode'::text,
    'allow_payment'::text,
    'video_recording_protection'::text,
    'instructor_skip_onboarding'::text,
    'instructor_hide_intro_video'::text,
    'announcement_bar_enabled'::text,
    'announcement_bar_text'::text,
    'announcement_bar_text_en'::text,
    'social_links'::text,
    'platform_taxes'::text
  ])) OR has_role(auth.uid(), 'admin'::user_role)
);

-- 3. Allow a teacher to accept an exact admin offer (OLD.status = 'offer_sent')
--    without allowing them to forge numbers or self-approve unreviewed requests.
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
    -- Once agreed, the agreed numbers and status are frozen for the teacher.
    IF OLD.status = 'agreed' THEN
      NEW.status := OLD.status;
      NEW.agreed_type := OLD.agreed_type;
      NEW.fixed_amount := OLD.fixed_amount;
      NEW.percentage_rate := OLD.percentage_rate;
      RETURN NEW;
    END IF;

    -- Teacher may accept an offer that the admin already sent, keeping exact admin numbers.
    IF OLD.status = 'offer_sent'
       AND NEW.status = 'agreed'
       AND NEW.fixed_amount IS NOT DISTINCT FROM OLD.fixed_amount
       AND NEW.percentage_rate IS NOT DISTINCT FROM OLD.percentage_rate THEN
      NEW.agreed_type := COALESCE(OLD.agreed_type, OLD.requested_type);
      RETURN NEW;
    END IF;

    -- Otherwise teacher can negotiate or re-request, never forge offer_sent/agreed.
    NEW.agreed_type := OLD.agreed_type;
    IF NEW.status IN ('agreed', 'offer_sent') AND NEW.status IS DISTINCT FROM OLD.status THEN
      NEW.status := OLD.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
