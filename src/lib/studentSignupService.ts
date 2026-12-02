import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/**
 * What a student picks on the signup page. A new account has no session until its
 * email is confirmed, so these ride in the account's metadata and are written to the
 * profile on the first signed-in visit (any page, any device).
 */
export interface StudentSignupMetadata {
  university_id?: string;
  major_id?: string;
  study_year?: string;
  academic_degree?: string;
  academic_year?: string;
  finalized_at?: string;
}

const PROFILE_FIELDS = ['university_id', 'major_id', 'study_year', 'academic_degree', 'academic_year'] as const;

/** Signup answers worth keeping; empty picks are dropped. */
export function buildStudentSignupMetadata(fields: Omit<StudentSignupMetadata, 'finalized_at'>): StudentSignupMetadata | undefined {
  const out: StudentSignupMetadata = {};
  for (const key of PROFILE_FIELDS) {
    const value = fields[key]?.trim();
    if (value) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** True while the account still carries signup answers that were never saved. */
export function hasPendingStudentSignup(user: User | null | undefined): boolean {
  const pending = user?.user_metadata?.student_signup as StudentSignupMetadata | undefined;
  return !!pending && !pending.finalized_at;
}

const inFlight = new Set<string>();

/**
 * Copies the signup answers into the profile, filling only fields that are still
 * empty so a later edit by the student is never overwritten. Runs once per account.
 * Returns true when the profile changed.
 */
export async function finalizePendingStudentSignup(user: User): Promise<boolean> {
  if (inFlight.has(user.id)) return false;
  inFlight.add(user.id);
  try {
    // Metadata on the cached user can be stale; read the account as it is now.
    const { data } = await supabase.auth.getUser();
    if (data.user?.id === user.id) user = data.user;
    const pending = user.user_metadata?.student_signup as StudentSignupMetadata | undefined;
    if (!pending || pending.finalized_at) return false;

    const { data: profile, error: readError } = await supabase
      .from('profiles')
      .select(PROFILE_FIELDS.join(','))
      .eq('id', user.id)
      .maybeSingle();
    if (readError) throw readError;

    const current = (profile || {}) as unknown as Record<string, string | null>;
    const update: Record<string, string> = {};
    for (const key of PROFILE_FIELDS) {
      const value = pending[key];
      if (value && !current[key]) update[key] = value;
    }

    if (Object.keys(update).length > 0) {
      const { error } = await supabase.from('profiles').update(update).eq('id', user.id);
      if (error) throw error;
    }

    await supabase.auth.updateUser({
      data: { student_signup: { ...pending, finalized_at: new Date().toISOString() } },
    });
    return Object.keys(update).length > 0;
  } finally {
    inFlight.delete(user.id);
  }
}
