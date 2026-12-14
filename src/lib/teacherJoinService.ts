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
  addTeacherCertificate,
  getTeacherCertificates,
  getTeacherContract,
  requestPayoutModel,
  sendLifecycleEmail,
  signTeacherPolicyContract,
  syncTeacherDataToCloud,
  upsertTeacherLifecycleProfile,
  type PayoutType,
} from '@/lib/teacherLifecycleService';
import { clearPendingCertificates, takePendingCertificates } from '@/lib/pendingTeacherFiles';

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
  payoutType?: PayoutType;
  percentageRate?: number;
  fixedAmount?: number;
  wantsCustomOffer?: boolean;
  payoutNotes?: string;
  signedName: string;
}

interface TeacherJoinMetadata {
  specialty: string;
  teaching_years: string;
  bio: string;
  payout?: {
    type: PayoutType;
    percentage_rate: number | null;
    fixed_amount: number | null;
    wants_custom_offer: boolean;
    notes: string;
  } | null;
  contract: {
    policy_version: string;
    signed_name: string;
    accepted_at: string;
    policy_ids: string[];
  };
  finalized_at?: string;
}

/** What the regular signup page (/signup, instructor role) collects beyond name, email and phone. */
export interface TeacherSignupMetadata {
  specialty: string;
  academic_degree: string;
  teaching_year: string;
  certificate_titles: string[];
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
    payout: form.payoutType
      ? {
          type: form.payoutType,
          percentage_rate:
            form.payoutType === 'fixed_per_course' ? null : form.percentageRate ?? DEFAULT_PERCENTAGE_RATE,
          fixed_amount: form.payoutType === 'percentage' ? null : form.fixedAmount ?? null,
          wants_custom_offer: Boolean(form.wantsCustomOffer),
          notes: (form.payoutNotes || '').trim(),
        }
      : null,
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
 * Writes what a new teacher entered at signup into the teacher tables and profile.
 * Before the email is confirmed there is no session, so both signup pages park the
 * answers in the account's metadata and this runs on the first signed-in dashboard
 * visit. Safe to call every visit: each part runs once.
 */
export async function finalizePendingTeacherJoin(user: User): Promise<boolean> {
  if (inFlight.has(user.id)) return false;
  inFlight.add(user.id);
  try {
    // Metadata on the cached user can be stale; read the account as it is now.
    const { data } = await supabase.auth.getUser();
    if (data.user?.id === user.id) user = data.user;
    const joined = await finalizeJoinPage(user);
    const signedUp = await finalizeSignupPage(user);
    return joined || signedUp;
  } finally {
    inFlight.delete(user.id);
  }
}

async function finalizeJoinPage(user: User): Promise<boolean> {
  const join = user.user_metadata?.teacher_join as TeacherJoinMetadata | undefined;
  if (!join || join.finalized_at) return false;

  const fullName = (user.user_metadata?.full_name as string) || join.contract.signed_name;
  const email = user.email || '';

  const profileUpdate: Record<string, string> = {};
  if (join.specialty) profileUpdate.specialty = join.specialty;
  if (join.bio) profileUpdate.bio = join.bio;
  if (join.teaching_years) profileUpdate.teaching_experience_years = join.teaching_years;
  if (Object.keys(profileUpdate).length > 0) {
    await supabase.from('profiles').update(profileUpdate as never).eq('id', user.id);
  }

  await upsertTeacherLifecycleProfile({ id: user.id, full_name: fullName, email, bio: join.bio || undefined });
  await syncTeacherDataToCloud(user.id, {
    signup: {
      source: 'join_page',
      specialty: join.specialty,
      teaching_years: join.teaching_years,
      bio: join.bio,
      payout_preference: join.payout || undefined,
      signed_name: join.contract.signed_name,
      submitted_at: join.contract.accepted_at,
    },
  });

  const existingContract = await getTeacherContract(user.id);
  if (!existingContract) {
    await signTeacherPolicyContract({
      teacherId: user.id,
      signedName: join.contract.signed_name || fullName,
      signedEmail: email,
    });
  }

  if (join.payout) {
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
  }

  await sendLifecycleEmail({ type: 'teacher_welcome', toEmail: email, toName: fullName }).catch(() => {});
  await supabase.auth.updateUser({
    data: { teacher_join: { ...join, finalized_at: new Date().toISOString() } },
  });
  return true;
}

async function finalizeSignupPage(user: User): Promise<boolean> {
  const signup = user.user_metadata?.teacher_signup as TeacherSignupMetadata | undefined;
  if (!signup || signup.finalized_at) return false;

  const fullName = (user.user_metadata?.full_name as string) || '';
  const email = user.email || '';

  const profileUpdate: Record<string, string> = {};
  if (signup.specialty) profileUpdate.specialty = signup.specialty;
  if (signup.academic_degree) profileUpdate.academic_degree = signup.academic_degree;
  if (signup.teaching_year) profileUpdate.teaching_year = signup.teaching_year;
  if (Object.keys(profileUpdate).length > 0) {
    await supabase.from('profiles').update(profileUpdate as never).eq('id', user.id);
  }

  await upsertTeacherLifecycleProfile({ id: user.id, full_name: fullName, email, onboarding_status: 'registered' });
  await syncTeacherDataToCloud(user.id, {
    signup: {
      source: 'signup_page',
      specialty: signup.specialty,
      academic_degree: signup.academic_degree,
      teaching_year: signup.teaching_year,
      certificate_titles: signup.certificate_titles,
      submitted_at: user.created_at,
    },
  });

  // Certificate files picked at signup are waiting on this device.
  const pending = email ? await takePendingCertificates(email) : [];
  if (pending.length > 0) {
    const saved = new Set((await getTeacherCertificates(user.id)).map((c) => c.file_name));
    for (const cert of pending) {
      if (saved.has(cert.fileName)) continue;
      await addTeacherCertificate(user.id, {
        title: cert.title,
        file_url: cert.fileData,
        file_name: cert.fileName,
        file_size: cert.fileSize,
      });
    }
    await clearPendingCertificates(email);
  }

  await sendLifecycleEmail({ type: 'teacher_welcome', toEmail: email, toName: fullName }).catch(() => {});
  await supabase.auth.updateUser({
    data: { teacher_signup: { ...signup, finalized_at: new Date().toISOString() } },
  });
  return true;
}
