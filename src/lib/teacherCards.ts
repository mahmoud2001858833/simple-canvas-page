// Teacher cards: the public face of a teacher on the home page (table public.teacher_cards).
// The teacher and admins edit the content; only an admin can show or hide a card.
import { supabase } from '@/integrations/supabase/client';

export interface TeacherCardData {
  instructor_id: string;
  display_name: string;
  display_name_ar: string;
  headline: string | null;
  headline_ar: string | null;
  bio: string | null;
  bio_ar: string | null;
  subjects: string[];
  years_experience: number | null;
  photo_url: string | null;
  is_visible: boolean;
  sort_order: number;
  updated_at?: string;
}

export interface PublicTeacherCard extends TeacherCardData {
  courses_count: number;
}

export const CARD_LIMITS = { name: 80, headline: 120, bio: 600, subjects: 8, subject: 40 } as const;
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// teacher_cards is newer than the generated Supabase types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cards = () => (supabase as any).from('teacher_cards');

export function emptyCard(instructorId: string, profile?: { full_name?: string | null; full_name_ar?: string | null; avatar_url?: string | null; specialty?: string | null }): TeacherCardData {
  return {
    instructor_id: instructorId,
    display_name: (profile?.full_name || '').slice(0, CARD_LIMITS.name),
    display_name_ar: (profile?.full_name_ar || profile?.full_name || '').slice(0, CARD_LIMITS.name),
    headline: null,
    headline_ar: profile?.specialty ? profile.specialty.slice(0, CARD_LIMITS.headline) : null,
    bio: null,
    bio_ar: null,
    subjects: [],
    years_experience: null,
    photo_url: profile?.avatar_url || null,
    is_visible: false,
    sort_order: 0,
  };
}

/** Normalises user input to what the table accepts. */
export function cleanCard(card: TeacherCardData): TeacherCardData {
  const t = (v: string | null | undefined, max: number) => {
    const s = (v || '').trim().slice(0, max);
    return s.length ? s : null;
  };
  const subjects = Array.from(
    new Set(card.subjects.map((s) => s.trim().slice(0, CARD_LIMITS.subject)).filter(Boolean)),
  ).slice(0, CARD_LIMITS.subjects);
  const years = card.years_experience === null || card.years_experience === undefined || Number.isNaN(Number(card.years_experience))
    ? null
    : Math.max(0, Math.min(70, Math.round(Number(card.years_experience))));
  return {
    ...card,
    display_name: (card.display_name || '').trim().slice(0, CARD_LIMITS.name),
    display_name_ar: (card.display_name_ar || '').trim().slice(0, CARD_LIMITS.name),
    headline: t(card.headline, CARD_LIMITS.headline),
    headline_ar: t(card.headline_ar, CARD_LIMITS.headline),
    bio: t(card.bio, CARD_LIMITS.bio),
    bio_ar: t(card.bio_ar, CARD_LIMITS.bio),
    subjects,
    years_experience: years,
    sort_order: Math.round(Number(card.sort_order) || 0),
  };
}

export async function fetchTeacherCard(instructorId: string): Promise<TeacherCardData | null> {
  const { data, error } = await cards().select('*').eq('instructor_id', instructorId).maybeSingle();
  if (error) throw error;
  return (data as TeacherCardData) || null;
}

/** Saves a card. `asAdmin` also writes visibility and order (the database ignores them for teachers). */
export async function saveTeacherCard(card: TeacherCardData, asAdmin: boolean): Promise<void> {
  const c = cleanCard(card);
  const row: Record<string, unknown> = {
    instructor_id: c.instructor_id,
    display_name: c.display_name,
    display_name_ar: c.display_name_ar,
    headline: c.headline,
    headline_ar: c.headline_ar,
    bio: c.bio,
    bio_ar: c.bio_ar,
    subjects: c.subjects,
    years_experience: c.years_experience,
    photo_url: c.photo_url,
  };
  if (asAdmin) {
    row.is_visible = c.is_visible;
    row.sort_order = c.sort_order;
  }
  const { error } = await cards().upsert(row, { onConflict: 'instructor_id' });
  if (error) throw error;
}

export async function setTeacherCardVisible(instructorId: string, visible: boolean, profile?: Parameters<typeof emptyCard>[1]): Promise<void> {
  const existing = await fetchTeacherCard(instructorId);
  if (!existing) {
    await saveTeacherCard({ ...emptyCard(instructorId, profile), is_visible: visible }, true);
    return;
  }
  const { error } = await cards().update({ is_visible: visible }).eq('instructor_id', instructorId);
  if (error) throw error;
}

export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'الصورة لازم تكون JPG أو PNG أو WebP';
  if (file.size > PHOTO_MAX_BYTES) return 'حجم الصورة أكبر من 3 ميغابايت';
  return null;
}

/** Uploads a card photo to <instructorId>/ and returns its public URL. */
export async function uploadTeacherPhoto(instructorId: string, file: File): Promise<string> {
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${instructorId}/card-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('teacher-photos').upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw error;
  return supabase.storage.from('teacher-photos').getPublicUrl(path).data.publicUrl;
}

/** Visible cards for the home page, with each teacher's number of active courses. */
export async function fetchPublicTeacherCards(): Promise<PublicTeacherCard[]> {
  const { data, error } = await cards()
    .select('*')
    .eq('is_visible', true)
    .order('sort_order', { ascending: true })
    .order('updated_at', { ascending: false })
    .limit(24);
  if (error) throw error;
  const list = (data || []) as TeacherCardData[];
  if (!list.length) return [];
  const { data: courses } = await supabase
    .from('courses')
    .select('instructor_id')
    .eq('is_active', true)
    .in('instructor_id', list.map((c) => c.instructor_id));
  const counts = new Map<string, number>();
  for (const c of courses || []) {
    const id = (c as { instructor_id: string | null }).instructor_id;
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return list.map((c) => ({ ...c, courses_count: counts.get(c.instructor_id) || 0 }));
}
