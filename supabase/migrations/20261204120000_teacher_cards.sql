-- ====================================================================
-- Teacher cards shown on the home page.
--
-- A card holds only what the teacher (or an admin) chose to show publicly, separate from
-- profiles (which holds private data such as phone and national id). The teacher and admins
-- edit the content; only an admin decides whether the card is shown on the home page.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.teacher_cards (
  instructor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  display_name_ar text NOT NULL DEFAULT '',
  headline text,
  headline_ar text,
  bio text,
  bio_ar text,
  subjects text[] NOT NULL DEFAULT '{}',
  years_experience integer CHECK (years_experience IS NULL OR years_experience BETWEEN 0 AND 70),
  photo_url text,
  is_visible boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teacher_cards_text_lengths CHECK (
    char_length(display_name) <= 80 AND char_length(display_name_ar) <= 80
    AND char_length(COALESCE(headline, '')) <= 120 AND char_length(COALESCE(headline_ar, '')) <= 120
    AND char_length(COALESCE(bio, '')) <= 600 AND char_length(COALESCE(bio_ar, '')) <= 600
    AND cardinality(subjects) <= 8
  )
);

ALTER TABLE public.teacher_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Visible teacher cards are public" ON public.teacher_cards;
CREATE POLICY "Visible teacher cards are public" ON public.teacher_cards
  FOR SELECT USING (is_visible);

DROP POLICY IF EXISTS "Teachers read own card" ON public.teacher_cards;
CREATE POLICY "Teachers read own card" ON public.teacher_cards
  FOR SELECT TO authenticated USING (instructor_id = auth.uid());

DROP POLICY IF EXISTS "Teachers create own card" ON public.teacher_cards;
CREATE POLICY "Teachers create own card" ON public.teacher_cards
  FOR INSERT TO authenticated
  WITH CHECK (instructor_id = auth.uid() AND public.has_role(auth.uid(), 'instructor'::user_role));

DROP POLICY IF EXISTS "Teachers update own card" ON public.teacher_cards;
CREATE POLICY "Teachers update own card" ON public.teacher_cards
  FOR UPDATE TO authenticated
  USING (instructor_id = auth.uid()) WITH CHECK (instructor_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage teacher cards" ON public.teacher_cards;
CREATE POLICY "Admins manage teacher cards" ON public.teacher_cards
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::user_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::user_role));

-- Only an admin may show/hide a card or change its order.
CREATE OR REPLACE FUNCTION public.guard_teacher_card_writes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::user_role) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.is_visible := false;
    NEW.sort_order := 0;
  ELSE
    NEW.is_visible := OLD.is_visible;
    NEW.sort_order := OLD.sort_order;
    NEW.instructor_id := OLD.instructor_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_teacher_card_writes ON public.teacher_cards;
CREATE TRIGGER guard_teacher_card_writes
  BEFORE INSERT OR UPDATE ON public.teacher_cards
  FOR EACH ROW EXECUTE FUNCTION public.guard_teacher_card_writes();

CREATE INDEX IF NOT EXISTS teacher_cards_visible_idx
  ON public.teacher_cards (sort_order, updated_at) WHERE is_visible;

-- Public photos for the cards: <instructor_id>/<file>. Teachers write their own folder.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('teacher-photos', 'teacher-photos', true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 3145728,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Teacher photos are public" ON storage.objects;
CREATE POLICY "Teacher photos are public" ON storage.objects
  FOR SELECT USING (bucket_id = 'teacher-photos');

DROP POLICY IF EXISTS "Teachers upload own photo" ON storage.objects;
CREATE POLICY "Teachers upload own photo" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'teacher-photos'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin'::user_role))
  );

DROP POLICY IF EXISTS "Teachers replace own photo" ON storage.objects;
CREATE POLICY "Teachers replace own photo" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'teacher-photos'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin'::user_role))
  );

DROP POLICY IF EXISTS "Teachers delete own photo" ON storage.objects;
CREATE POLICY "Teachers delete own photo" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'teacher-photos'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin'::user_role))
  );
