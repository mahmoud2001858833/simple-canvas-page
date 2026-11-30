/**
 * One-page teacher join flow (/join).
 *
 * The landing page collects everything in one go: account, teaching profile,
 * payout preference and the signed contract. Because new accounts usually
 * need to confirm their email before they have a session, the answers are
 * stored in the account's signup metadata (`teacher_join`). They are written
 * to the teacher tables the first time the teacher is signed in — right away
 * when signup returns a session, otherwise on the first visit to /instructor.
 */
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { normalizeEmail } from '@/lib/email';
import {
  DEFAULT_TEACHER_POLICIES,
  getTeacherContract,
  requestPayoutModel,
  signTeacherPolicyContract,
  type PayoutType,
} from '@/lib/teacherLifecycleService';

export const TEACHER_JOIN_POLICY_VERSION = 'v1.0';
export const DEFAULT_PERCENTAGE_RATE = 80;

export interface TeacherJoinForm {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  specialty: string;
  teachingYears: string;
  bio: string;
  payoutType: PayoutType;
  percentageRate?: number;
  fixedAmount?: number;
  wantsCustomOffer: boolean;
  payoutNotes: string;
  signedName: string;
}

interface TeacherJoinMetadata {
  specialty: string;
  teaching_years: string;
  bio: string;
  payout: {
    type: PayoutType;
    percentage_rate: number | null;
    fixed_amount: number | null;
    wants_custom_offer: boolean;
    notes: string;
  };
  contract: {
    policy_version: string;
    signed_name: string;
    accepted_at: string;
    policy_ids: string[];
  };
  finalized_at?: string;
}

export type TeacherJoinResult =
  | { ok: true; hasSession: boolean; email: string }
  | { ok: false; message: string };

function translateSignupError(message: string): string {
  if (message.includes('User already registered')) return 'هذا البريد مسجّل مسبقاً. سجّل دخولك بدلاً من ذلك.';
  if (message.includes('Password should be')) return 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.';
  if (message.includes('Invalid email')) return 'البريد الإلكتروني غير صحيح.';
  if (message.toLowerCase().includes('rate limit')) return 'محاولات كثيرة. انتظر دقيقة ثم حاول مجدداً.';
  return message;
}

export async function submitTeacherJoin(form: TeacherJoinForm): Promise<TeacherJoinResult> {
  const email = normalizeEmail(form.email);
  const join: TeacherJoinMetadata = {
    specialty: form.specialty.trim(),
    teaching_years: form.teachingYears,
    bio: form.bio.trim(),
    payout: {
      type: form.payoutType,
      percentage_rate: form.payoutType === 'fixed_per_course' ? null : form.percentageRate ?? DEFAULT_PERCENTAGE_RATE,
      fixed_amount: form.payoutType === 'percentage' ? null : form.fixedAmount ?? null,
      wants_custom_offer: form.wantsCustomOffer,
      notes: form.payoutNotes.trim(),
    },
    contract: {
      policy_version: TEACHER_JOIN_POLICY_VERSION,
      signed_name: form.signedName.trim(),
      accepted_at: new Date().toISOString(),
      policy_ids: DEFAULT_TEACHER_POLICIES.map((p) => p.id),
    },
  };

  const { data, error } = await supabase.auth.signUp({
    email,
    password: form.password,
    options: {
      emailRedirectTo: `${window.location.origin}/login`,
      data: {
        full_name: form.fullName.trim(),
        // handle_new_user() gives the account the instructor role from this field.
        role: 'instructor',
        phone: form.phone,
        teacher_join: join,
      },
    },
  });

  if (error) return { ok: false, message: translateSignupError(error.message) };
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { ok: false, message: translateSignupError('User already registered') };
  }

  if (data.session && data.user) {
    await finalizePendingTeacherJoin(data.user).catch((e) => console.warn('Teacher join finalize deferred:', e));
  }
  return { ok: true, hasSession: !!data.session, email };
}

const inFlight = new Set<string>();

/**
 * Writes the answers saved at signup into the teacher tables. Safe to call on
 * every dashboard visit: it does nothing once the join is finalized.
 */
export async function finalizePendingTeacherJoin(user: User): Promise<boolean> {
  const join = user.user_metadata?.teacher_join as TeacherJoinMetadata | undefined;
  if (!join || join.finalized_at || inFlight.has(user.id)) return false;
  inFlight.add(user.id);

  try {
    const fullName = (user.user_metadata?.full_name as string) || join.contract.signed_name;
    const email = user.email || '';

    const profileUpdate: Record<string, string> = {};
    if (join.specialty) profileUpdate.specialty = join.specialty;
    if (join.bio) profileUpdate.bio = join.bio;
    if (join.teaching_years) profileUpdate.teaching_year = join.teaching_years;
    if (Object.keys(profileUpdate).length > 0) {
      await supabase.from('profiles').update(profileUpdate as never).eq('id', user.id);
    }

    const existingContract = await getTeacherContract(user.id);
    if (!existingContract) {
      await signTeacherPolicyContract({
        teacherId: user.id,
        signedName: join.contract.signed_name || fullName,
        signedEmail: email,
      });
    }

    const notes = [
      join.payout.wants_custom_offer ? 'المعلم يطلب عرضاً مخصصاً (من صفحة الانضمام).' : '',
      join.payout.notes,
    ]
      .filter(Boolean)
      .join(' — ');
    await requestPayoutModel({
      teacherId: user.id,
      requestedType: join.payout.type,
      percentageRate: join.payout.percentage_rate ?? undefined,
      fixedAmount: join.payout.fixed_amount ?? undefined,
      notes,
    });

    await supabase.auth.updateUser({
      data: { teacher_join: { ...join, finalized_at: new Date().toISOString() } },
    });
    return true;
  } finally {
    inFlight.delete(user.id);
  }
}
