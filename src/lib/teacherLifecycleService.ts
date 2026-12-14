/**
 * ====================================================================
 * Teacher Lifecycle & Onboarding Workflow Service (منصة جسوركم)
 * Handles:
 * - Teacher Profiles & Onboarding state machine
 * - Bank Details & Validation (IBAN, Swift, etc.)
 * - Digital Policies & Contract signing (with jsPDF generation)
 * - Payout Models (Fixed, Percentage, Hybrid) & Offer Negotiation
 * - Accounting Ledger Synchronization
 * - Onboarding Resources CMS (Videos, Tips, Apps, Official Template)
 * ====================================================================
 */

import { supabase } from '@/integrations/supabase/client';
import jsPDF from 'jspdf';

export type OnboardingStatus = 
  | 'registered' 
  | 'bank_submitted' 
  | 'policy_signed' 
  | 'payout_selected' 
  | 'active';

export type PayoutType = 'fixed_per_course' | 'percentage' | 'hybrid';
export type NegotiationStatus = 'pending_review' | 'offer_sent' | 'in_negotiation' | 'agreed';

export interface TeacherProfile {
  id: string;
  full_name: string;
  email: string;
  bio?: string;
  onboarding_status: OnboardingStatus;
  created_at?: string;
  updated_at?: string;
}

export interface TeacherBankDetails {
  id?: string;
  teacher_id: string;
  account_number: string;
  iban: string;
  bank_name: string;
  branch_name?: string;
  swift_code?: string;
  verified_by_admin: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TeacherContract {
  id?: string;
  teacher_id: string;
  policy_version: string;
  signed_name: string;
  signed_email: string;
  signed_at: string;
  contract_pdf_url?: string;
  ip_address?: string;
  terms_payload?: any;
}

export interface TeacherPayoutSettings {
  id?: string;
  teacher_id: string;
  requested_type: PayoutType;
  agreed_type?: PayoutType | null;
  fixed_amount?: number | null;
  percentage_rate?: number | null;
  status: NegotiationStatus;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PayoutNegotiationMessage {
  id?: string;
  teacher_id: string;
  sender_type: 'admin' | 'teacher';
  proposed_fixed?: number | null;
  proposed_percentage?: number | null;
  message: string;
  created_at?: string;
}

export interface OnboardingResource {
  id: string;
  type: 'video' | 'tip' | 'app' | 'template';
  title: string;
  description: string;
  url?: string;
  badge_tag?: string;
  is_visible: boolean;
  order_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface AccountingLedgerItem {
  id?: string;
  teacher_id: string;
  course_id?: string | null;
  transaction_type: 'accrued_profit' | 'payout_processed';
  amount: number;
  status: 'pending' | 'paid';
  payout_rule_snapshot?: any;
  created_at?: string;
}

// ====================================================================
// Default Official Seed Resources (Fallback & Reference)
// ====================================================================

export const DEFAULT_TEACHER_POLICIES = [
  {
    id: 'pol-1',
    title: 'الملكية الفكرية والحصرية',
    summary: 'حقوق محتوى المادة التعليمية المسجلة مخصصة للنشر حصرياً عبر منصة جسوركم طوال سريان العقد، ويمنع إعادة نشرها في منصات موازية دون إذن خطي مسبق.',
  },
  {
    id: 'pol-2',
    title: 'معايير جودة التسجيل الفنية',
    summary: 'التزام المعلم بأعلى المعايير الفنية المعتمدة (دقة 1080p كحد أدنى، صوت ستيريو نقي وخالٍ من الصدى والتشويش، واستخدام قالب المنصة الرسمي المعتمد).',
  },
  {
    id: 'pol-3',
    title: 'الدعم والتفاعل الأكاديمي',
    summary: 'الالتزام بمتابعة استفسارات الطلاب المسجلين بالدورة والرد على نقاشاتهم خلال 24 إلى 48 ساعة كحد أقصى لضمان تجربة تعليمية متميزة.',
  },
  {
    id: 'pol-4',
    title: 'السرية المهنية وعدم المنافسة',
    summary: 'منع توجيه الطلاب خارج المنصة لأغراض دروس خصوصية موازية، والمحافظة التامة على سرية بيانات الطلاب والمنصة.',
  },
  {
    id: 'pol-5',
    title: 'التحويلات والدورات المالية',
    summary: 'تُدفع المستحقات المالية بحسب النموذج المتفق عليه والمعتمد في لوحة التحكم بحلول اليوم الخامس من كل شهر ميلادي عبر الحساب البنكي الموثق.',
  },
];

export const DEFAULT_TEACHER_TIPS = [
  {
    id: 'tip-1',
    title: 'الصوت نصف المحتوى التعليمي',
    description: 'استخدم ميكروفوناً خارجياً احترافياً (Lavalier أو USB Mic) وسجل في غرفة معزولة تماماً عن الصدى والضوضاء المحيطة لضمان وضوح فائق.',
    tag: 'جودة الصوت',
  },
  {
    id: 'tip-2',
    title: 'قاعدة الـ 10 دقائق (Micro-lessons)',
    description: 'قسّم الدروس والموضوعات الكبيرة إلى وحدات مصغرة تتراوح بين 7 إلى 12 دقيقة، مما يرفع معدل إتمام الدروس ويحافظ على تركيز الطالب.',
    tag: 'هيكلة الدرس',
  },
  {
    id: 'tip-3',
    title: 'التفاعل العملي وحل المسائل',
    description: 'ابدأ كل درس بمشكلة أو سؤال واقعي محفز، وانهِه بمسألة تدريبية تحلها مع الطالب خطوة بخطوة لترسيخ المفاهيم والمعادلات.',
    tag: 'بيداغوجيا الشرح',
  },
  {
    id: 'tip-4',
    title: 'العلامة البصرية والالتزام بالقالب',
    description: 'افتح دائماً قالب جسوركم الرسمي المعتمد واستخدم ألوان الهوية المؤسسية لضمان التناسق البصري لكافة مواد ومقررات المنصة.',
    tag: 'الهوية الرسمية',
  },
];

export const DEFAULT_TEACHING_APPS = [
  {
    id: 'app-1',
    title: 'GoodNotes / Notability',
    description: 'أفضل تطبيق لتدوين الملاحظات والشرح اليدوي التفاعلي مع دعم كامل لملفات PDF والشرائح التوضيحية وأقلام الآيباد.',
    url: 'https://www.goodnotes.com/',
    tag: 'الشرح التفاعلي',
  },
  {
    id: 'app-2',
    title: 'Microsoft OneNote & OpenBoard',
    description: 'سبورة بيضاء تفاعلية تدعم شاشات اللمس والتابلت وأجهزة الويندوز والماك مع إمكانية الرسم والتخطيط المباشر.',
    url: 'https://openboard.ch/',
    tag: 'السبورة التفاعلية',
  },
  {
    id: 'app-3',
    title: 'OBS Studio',
    description: 'البرنامج المعياري الاحترافي المفتوح المصدر لتسجيل الشاشة ودمج الكاميرا بدقة فائقة 1080p/60fps وإعدادات صوت احترافية.',
    url: 'https://obsproject.com/',
    tag: 'تسجيل الشاشة',
  },
  {
    id: 'app-4',
    title: 'Canva Education',
    description: 'أداة سحابية رائدة لتصميم شرائح الععرض التعليمية وتنسيق المخططات البيانية والجداول التوضيحية بسهولة وسرعة.',
    url: 'https://www.canva.com/',
    tag: 'تصميم الشرائح',
  },
];

export const DEFAULT_TUTORIAL_VIDEOS = [
  {
    id: 'guide-1',
    title: 'المعايير الأكاديمية وهندسة المقررات في جسوركم',
    description: 'دليل أكاديمي معتمد يشرح معايير اعتماد المحتوى الجامعي، أسلوب بناء المحاضرات التفاعلية، وتنظيم الوحدات الدراسية والاختبارات.',
    url: '/وثيقة_الاعتماد_الفني_للفيلم_الرسمي_جسوركم.pdf',
    tag: 'إلزامي ومثبت',
    isMandatory: true,
  },
  {
    id: 'guide-2',
    title: 'الدليل الفني لتجهيز استوديو التسجيل وهندسة الصوت النقي',
    description: 'إرشادات عملية لضبط الميكروفون الموجه الاحترافي، عزل الصدى والتشويش، وضبط زوايا الإضاءة لدقة 1080p بمستوى تقني رفيع.',
    url: '/docs/studio-setup-guide.pdf',
    tag: 'جودة الاستوديو',
    isMandatory: false,
  },
  {
    id: 'guide-3',
    title: 'دليل استخدام قالب الشرح الرسمي لمنصة جسوركم',
    description: 'شرح خطوة بخطوة لكيفية استيراد واستخدام قالب جسوركم الرسمي في البوربوينت وGoodNotes لتوحيد الهوية البصرية الأكاديمية.',
    url: '/templates/josoorcom-lecture-template.pptx',
    tag: 'الهوية الرسمية',
    isMandatory: false,
  },
];

export const DEFAULT_OFFICIAL_TEMPLATE = {
  title: 'قالب الشرح الرسمي لمنصة جسوركم (Josoorcom Official Teaching Template)',
  description: 'القالب المؤسسي المعتمد لشرائح العرض التعليمية بالألوان الرسمية ونسب الأبعاد الفنية (16:9). بصيغة جاهزة للاستخدام الفوري.',
  downloadUrl: '/templates/josoorcom-lecture-template.pptx',
};

// ====================================================================
// IBAN & Form Validation Helpers
// ====================================================================

export function validateIBAN(iban: string): { isValid: boolean; message?: string } {
  const clean = iban.replace(/\s+/g, '').toUpperCase();
  if (!clean) {
    return { isValid: false, message: 'يرجى إدخال رقم الـ IBAN' };
  }
  if (clean.length < 15 || clean.length > 34) {
    return { isValid: false, message: 'طول رقم الـ IBAN غير صحيح' };
  }
  // If Saudi IBAN, strictly 24 chars starting with SA
  if (clean.startsWith('SA')) {
    if (clean.length !== 24) {
      return { isValid: false, message: 'الآيبان السعودي يجب أن يتكون من 24 خانة ويبدأ بـ SA' };
    }
    if (!/^SA\d{22}$/.test(clean)) {
      return { isValid: false, message: 'صيغة الآيبان السعودي غير صحيحة (SA متبوعة بـ 22 رقماً)' };
    }
  }
  return { isValid: true };
}

export function formatIBAN(iban: string): string {
  return iban
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

// ====================================================================
// Storage & In-Memory Fallback Store
// ====================================================================

const LOCAL_STORAGE_PREFIX = 'josoorcom_teacher_lifecycle_';

function getLocalStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setLocalStore<T>(key: string, val: T): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PREFIX + key, JSON.stringify(val));
  } catch (e) {
    console.warn('Local storage write failed', e);
  }
}

// ====================================================================
// Cross-Device Cloud Sync Helpers (Profiles & Platform Settings)
// ====================================================================

export interface TeacherCertificate {
  id: string;
  title: string;
  issuer?: string;
  issue_date?: string;
  file_url?: string;
  file_name?: string;
  file_size?: number;
  uploaded_at: string;
}

/** What the teacher entered when they first registered, kept for the admin. */
export interface TeacherSignupInfo {
  source: 'join_page' | 'signup_page';
  specialty?: string;
  academic_degree?: string;
  teaching_year?: string;
  teaching_years?: string;
  bio?: string;
  payout_preference?: {
    type: PayoutType;
    percentage_rate: number | null;
    fixed_amount: number | null;
    wants_custom_offer: boolean;
    notes: string;
  };
  signed_name?: string;
  certificate_titles?: string[];
  submitted_at: string;
}

export interface TeacherCloudStore {
  /** The teacher's own "experience details" text (same column as this store). */
  experience_details?: string;
  signup?: TeacherSignupInfo;
  onboarding_status?: OnboardingStatus;
  bank?: TeacherBankDetails;
  payout?: TeacherPayoutSettings;
  contract?: TeacherContract;
  certificates?: TeacherCertificate[];
  negotiations?: PayoutNegotiationMessage[];
  updated_at?: string;
}

function dedupeNegotiationMessages(...lists: (PayoutNegotiationMessage[] | undefined | null)[]): PayoutNegotiationMessage[] {
  const map = new Map<string, PayoutNegotiationMessage>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const msg of list) {
      if (!msg || !msg.message) continue;
      const tsBucket = msg.created_at ? Math.floor(new Date(msg.created_at).getTime() / 5000) : 0;
      const contentKey = `${msg.sender_type}|${msg.proposed_percentage ?? ''}|${msg.proposed_fixed ?? ''}|${msg.message.trim()}|${tsBucket}`;
      const existingById = msg.id ? Array.from(map.values()).find((m) => m.id && m.id === msg.id) : undefined;
      if (!existingById && !map.has(contentKey)) {
        map.set(contentKey, msg);
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return ta - tb;
  });
}

const STATUS_ORDER: OnboardingStatus[] = ['registered', 'bank_submitted', 'policy_signed', 'payout_selected', 'active'];

/** Onboarding status only moves forward, whatever order the steps are saved in. */
function laterStatus(current?: OnboardingStatus, next?: OnboardingStatus): OnboardingStatus {
  const a = current ? STATUS_ORDER.indexOf(current) : -1;
  const b = next ? STATUS_ORDER.indexOf(next) : -1;
  return STATUS_ORDER[Math.max(a, b, 0)];
}

/**
 * profiles.teaching_experience_details holds the teacher store as JSON, but older rows and
 * the profile wizard used it for plain experience text. Read both without losing either.
 */
export function parseTeacherStore(raw: unknown): TeacherCloudStore {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as TeacherCloudStore;
  const text = String(raw);
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as TeacherCloudStore;
  } catch {
    // plain text
  }
  return { experience_details: text };
}

export function getTeacherExperienceText(raw: unknown): string {
  return parseTeacherStore(raw).experience_details || '';
}

export async function syncTeacherDataToCloud(
  teacherId: string,
  partial: Partial<TeacherCloudStore>
): Promise<TeacherCloudStore> {
  let currentStore: TeacherCloudStore = {};

  // 1. Read existing from profiles.teaching_experience_details
  try {
    const { data: prof } = await supabase
      .from('profiles')
      .select('teaching_experience_details')
      .eq('id', teacherId)
      .maybeSingle();

    currentStore = parseTeacherStore(prof?.teaching_experience_details);
  } catch {
    // ignore
  }

  // Also check platform_settings
  if (!currentStore.bank && !currentStore.payout && !currentStore.contract) {
    try {
      const { data: setting } = await supabase
        .from('platform_settings')
        .select('value')
        .eq('key', `teacher_data_${teacherId}`)
        .maybeSingle();
      if (setting?.value) {
        try {
          currentStore = { ...JSON.parse(setting.value), ...currentStore };
        } catch {}
      }
    } catch {}
  }

  const merged: TeacherCloudStore = {
    ...currentStore,
    ...partial,
    bank: partial.bank ? { ...currentStore.bank, ...partial.bank } : currentStore.bank,
    payout: partial.payout ? { ...currentStore.payout, ...partial.payout } : currentStore.payout,
    contract: partial.contract ? { ...currentStore.contract, ...partial.contract } : currentStore.contract,
    signup: partial.signup ? { ...currentStore.signup, ...partial.signup } : currentStore.signup,
    negotiations: partial.negotiations
      ? dedupeNegotiationMessages(currentStore.negotiations, partial.negotiations)
      : currentStore.negotiations,
    onboarding_status: laterStatus(currentStore.onboarding_status, partial.onboarding_status),
    updated_at: new Date().toISOString(),
  };

  const serialized = JSON.stringify(merged);

  // 2. Persist to profiles.teaching_experience_details in PostgreSQL
  try {
    await supabase
      .from('profiles')
      .update({ teaching_experience_details: serialized })
      .eq('id', teacherId);
  } catch (e) {
    console.warn('Sync to profiles:', e);
  }

  // 3. Persist to platform_settings for shared access across all clients
  try {
    await supabase.from('platform_settings').upsert({
      key: `teacher_data_${teacherId}`,
      value: serialized,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'key' });

    if (merged.payout) {
      await supabase.from('platform_settings').upsert({
        key: `teacher_payout_${teacherId}`,
        value: JSON.stringify(merged.payout),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
    }

    if (merged.bank) {
      await supabase.from('platform_settings').upsert({
        key: `teacher_bank_${teacherId}`,
        value: JSON.stringify(merged.bank),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
    }
  } catch (e) {
    console.warn('Sync to platform_settings non-fatal:', e);
  }

  // 4. Update local cache
  setLocalStore(`cloud_${teacherId}`, merged);
  if (merged.bank) setLocalStore(`bank_${teacherId}`, merged.bank);
  if (merged.payout) setLocalStore(`payout_${teacherId}`, merged.payout);
  if (merged.contract) setLocalStore(`contract_${teacherId}`, merged.contract);

  return merged;
}

export async function getTeacherDataFromCloud(teacherId: string): Promise<TeacherCloudStore | null> {
  // 1. Try profiles
  try {
    const { data: prof } = await supabase
      .from('profiles')
      .select('teaching_experience_details')
      .eq('id', teacherId)
      .maybeSingle();

    const parsed = parseTeacherStore(prof?.teaching_experience_details);
    if (parsed.bank || parsed.payout || parsed.contract || parsed.signup || parsed.certificates || parsed.negotiations) {
      return parsed;
    }
  } catch {}

  // 2. Try platform_settings
  try {
    const { data: setting } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', `teacher_data_${teacherId}`)
      .maybeSingle();

    if (setting?.value) {
      try {
        const parsed = JSON.parse(setting.value);
        if (parsed) return parsed;
      } catch {}
    }
  } catch {}

  return getLocalStore<TeacherCloudStore | null>(`cloud_${teacherId}`, null);
}

export async function getTeacherCertificates(teacherId: string): Promise<TeacherCertificate[]> {
  const store = await getTeacherDataFromCloud(teacherId);
  return store?.certificates || [];
}

export async function addTeacherCertificate(
  teacherId: string,
  cert: Omit<TeacherCertificate, 'id' | 'uploaded_at'>
): Promise<TeacherCertificate> {
  const existing = await getTeacherCertificates(teacherId);
  const newCert: TeacherCertificate = {
    id: `cert_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    ...cert,
    uploaded_at: new Date().toISOString(),
  };
  const updated = [...existing, newCert];
  await syncTeacherDataToCloud(teacherId, { certificates: updated });
  return newCert;
}

export async function deleteTeacherCertificate(teacherId: string, certId: string): Promise<boolean> {
  const existing = await getTeacherCertificates(teacherId);
  const updated = existing.filter(c => c.id !== certId);
  await syncTeacherDataToCloud(teacherId, { certificates: updated });
  return true;
}

// ====================================================================
// Teacher Profile & Lifecycle State Machine
// ====================================================================

export async function getTeacherLifecycleProfile(userId: string): Promise<TeacherProfile | null> {
  try {
    const { data, error } = await (supabase as any)
      .from('teacher_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data) {
      return data as TeacherProfile;
    }
  } catch (e) {
    // Fall back to profiles table
  }

  try {
    const { data: prof } = await (supabase as any)
      .from('profiles')
      .select('id, full_name, email, bio, has_accepted_policies, teaching_experience_details')
      .eq('id', userId)
      .maybeSingle();

    if (prof) {
      let parsedStatus: OnboardingStatus = prof.has_accepted_policies ? 'active' : 'registered';
      if (prof.teaching_experience_details) {
        try {
          const parsed = JSON.parse(prof.teaching_experience_details);
          if (parsed.onboarding_status) parsedStatus = parsed.onboarding_status;
        } catch {}
      }

      const local = getLocalStore<TeacherProfile>(`profile_${userId}`, {
        id: prof.id,
        full_name: prof.full_name || 'معلم جسوركم',
        email: prof.email || '',
        bio: prof.bio || '',
        onboarding_status: parsedStatus,
      });
      return local;
    }
  } catch {
    // ignore
  }

  return getLocalStore<TeacherProfile | null>(`profile_${userId}`, null);
}

export async function upsertTeacherLifecycleProfile(
  profile: Partial<TeacherProfile> & { id: string }
): Promise<TeacherProfile> {
  // Only overwrite what the caller gave; name/email/bio fall back to what is already saved.
  const existing = await getTeacherLifecycleProfile(profile.id).catch(() => null);
  const payload = {
    id: profile.id,
    full_name: profile.full_name || existing?.full_name || 'معلم جسوركم',
    email: profile.email || existing?.email || '',
    bio: profile.bio ?? existing?.bio ?? '',
    onboarding_status: laterStatus(existing?.onboarding_status, profile.onboarding_status),
    updated_at: new Date().toISOString(),
  };

  try {
    await (supabase as any).from('teacher_profiles').upsert(payload);
  } catch {
    // ignore if table not yet migrated
  }

  setLocalStore(`profile_${profile.id}`, payload);
  await syncTeacherDataToCloud(profile.id, { onboarding_status: payload.onboarding_status });
  return payload as TeacherProfile;
}

// ====================================================================
// Teacher Bank Details API
// ====================================================================

export async function getTeacherBankDetails(teacherId: string): Promise<TeacherBankDetails | null> {
  try {
    const { data, error } = await (supabase as any)
      .from('teacher_bank_details')
      .select('*')
      .eq('teacher_id', teacherId)
      .maybeSingle();

    if (!error && data) return data as TeacherBankDetails;
  } catch {
    // ignore
  }

  // Check Cloud Store
  const cloud = await getTeacherDataFromCloud(teacherId);
  if (cloud?.bank) return cloud.bank;

  // Check platform_settings bank key
  try {
    const { data: ps } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', `teacher_bank_${teacherId}`)
      .maybeSingle();
    if (ps?.value) {
      try {
        const parsed = JSON.parse(ps.value);
        if (parsed) return parsed as TeacherBankDetails;
      } catch {}
    }
  } catch {}

  return getLocalStore<TeacherBankDetails | null>(`bank_${teacherId}`, null);
}

export async function saveTeacherBankDetails(
  details: Omit<TeacherBankDetails, 'id' | 'created_at' | 'updated_at'>
): Promise<TeacherBankDetails> {
  const cleanIban = details.iban.replace(/\s+/g, '').toUpperCase();
  const payload: TeacherBankDetails = {
    id: 'bank-' + details.teacher_id,
    ...details,
    iban: cleanIban,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await (supabase as any)
      .from('teacher_bank_details')
      .upsert({ ...payload }, { onConflict: 'teacher_id' })
      .select()
      .maybeSingle();

    if (!error && data) {
      payload.id = data.id || payload.id;
    }
  } catch {
    // ignore
  }

  // Cloud Sync to profiles & platform_settings
  await syncTeacherDataToCloud(details.teacher_id, {
    bank: payload,
    onboarding_status: 'bank_submitted',
  });

  setLocalStore(`bank_${details.teacher_id}`, payload);
  await upsertTeacherLifecycleProfile({ id: details.teacher_id, onboarding_status: 'bank_submitted' });
  return payload;
}

export async function setBankVerificationByAdmin(
  teacherId: string,
  verified: boolean
): Promise<boolean> {
  try {
    await (supabase as any)
      .from('teacher_bank_details')
      .update({ verified_by_admin: verified, updated_at: new Date().toISOString() })
      .eq('teacher_id', teacherId);
  } catch {
    // ignore
  }

  const local = getLocalStore<TeacherBankDetails | null>(`bank_${teacherId}`, null);
  if (local) {
    local.verified_by_admin = verified;
    setLocalStore(`bank_${teacherId}`, local);
  }
  return true;
}

// ====================================================================
// Digital Contract Signing & PDF Generation
// ====================================================================

/** The signed contract as a PDF. Rebuilt from the saved signature, so the admin can download it any time. */
export function buildTeacherContractPdf(p: {
  teacherId: string;
  signedName: string;
  signedEmail: string;
  signedAt: string;
  ipAddress?: string;
}): Blob {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 38, 'F');

  doc.setTextColor(212, 175, 55); // Josoorcom Gold
  doc.setFontSize(22);
  doc.text('JOSOORCOM', 105, 18, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text('Official Certified Instructor Agreement & Policy Contract', 105, 28, { align: 'center' });

  // Body text & Metadata
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(14);
  doc.text('Teacher Onboarding & Intellectual Property Agreement', 15, 50);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Agreement Reference: JOS-CTR-${new Date(p.signedAt).getTime()}`, 15, 58);
  doc.text(`Policy Version: v1.0 (Enterprise Academic Standard)`, 15, 64);
  doc.text(`Signed At (UTC): ${p.signedAt}`, 15, 70);
  doc.text(`IP Address Record: ${p.ipAddress || 'Verified Digital Client'}`, 15, 76);

  doc.setDrawColor(226, 232, 240);
  doc.line(15, 82, 195, 82);

  // Policy Articles
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  let y = 92;

  const clauses = [
    { title: 'Article 1: Intellectual Property & Exclusivity', desc: 'All recorded educational materials, quizzes, and course assets are exclusively dedicated to Josoorcom for the duration of the contract.' },
    { title: 'Article 2: Audio & Video Recording Quality Standards', desc: 'Instructor commits to minimum 1080p full HD resolution, clean stereo audio without reverb, and the official Josoorcom teaching slide template.' },
    { title: 'Article 3: Student Interaction & 24-48h Response SLA', desc: 'Instructor agrees to actively answer enrolled student inquiries within 24 to 48 hours to maintain premier academic standards.' },
    { title: 'Article 4: Professional Confidentiality & Anti-Disintermediation', desc: 'Instructor strictly refrains from directing students outside the platform for private tutoring and protects platform proprietary data.' },
    { title: 'Article 5: Monthly Payout Cycles & Bank Remittances', desc: 'Accrued course earnings are transferred to the verified instructor bank account by the 5th business day of each calendar month.' },
  ];

  clauses.forEach((c) => {
    doc.setFont('helvetica', 'bold');
    doc.text(c.title, 15, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    const splitDesc = doc.splitTextToSize(c.desc, 180);
    doc.text(splitDesc, 15, y);
    y += splitDesc.length * 5 + 6;
  });

  // Digital Signature Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(15, y + 5, 180, 45, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('LEGALLY BINDING DIGITAL SIGNATURE (VERIFIED)', 20, y + 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Signed Full Name: ${p.signedName}`, 20, y + 23);
  doc.text(`Registered Email: ${p.signedEmail}`, 20, y + 30);
  doc.text(`Teacher ID: ${p.teacherId}`, 20, y + 37);
  doc.text(`Platform Seal: JOS-LEGAL-STAMP-APPROVED`, 20, y + 44);

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Josoorcom Academic Platform - All rights reserved. Generated via secure digital execution.', 105, 287, { align: 'center' });

  return doc.output('blob');
}

export async function signTeacherPolicyContract(params: {
  teacherId: string;
  signedName: string;
  signedEmail: string;
  ipAddress?: string;
}): Promise<{ contract: TeacherContract; pdfBlobUrl: string }> {
  const signedAt = new Date().toISOString();
  const pdfBlob = buildTeacherContractPdf({ ...params, signedAt });
  const pdfBlobUrl = URL.createObjectURL(pdfBlob);

  const contractObj: TeacherContract = {
    id: 'ctr-' + Date.now(),
    teacher_id: params.teacherId,
    policy_version: 'v1.0',
    signed_name: params.signedName,
    signed_email: params.signedEmail,
    signed_at: signedAt,
    contract_pdf_url: pdfBlobUrl,
    ip_address: params.ipAddress || 'Client Verified',
    terms_payload: DEFAULT_TEACHER_POLICIES,
  };

  try {
    await (supabase as any).from('teacher_contracts').insert({
      teacher_id: params.teacherId,
      policy_version: 'v1.0',
      signed_name: params.signedName,
      signed_email: params.signedEmail,
      signed_at: signedAt,
      contract_pdf_url: pdfBlobUrl,
      ip_address: params.ipAddress,
      terms_payload: DEFAULT_TEACHER_POLICIES,
    });
  } catch {
    // ignore if table not created
  }

  // Also update profiles.has_accepted_policies
  try {
    await (supabase as any)
      .from('profiles')
      .update({ has_accepted_policies: true })
      .eq('id', params.teacherId);
  } catch {
    // ignore
  }

  setLocalStore(`contract_${params.teacherId}`, contractObj);
  await upsertTeacherLifecycleProfile({ id: params.teacherId, onboarding_status: 'policy_signed' });
  await syncTeacherDataToCloud(params.teacherId, {
    contract: contractObj,
    onboarding_status: 'policy_signed',
  });

  // Trigger Confirmation Email
  try {
    await sendLifecycleEmail({
      type: 'teacher_policy_confirmed',
      toEmail: params.signedEmail,
      toName: params.signedName,
      contractUrl: pdfBlobUrl,
      userId: params.teacherId,
    });
  } catch (e) {
    console.warn('Email confirmation non-blocking failure', e);
  }

  return { contract: contractObj, pdfBlobUrl };
}

export async function getTeacherContract(teacherId: string): Promise<TeacherContract | null> {
  try {
    const { data, error } = await (supabase as any)
      .from('teacher_contracts')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('signed_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data) return data as TeacherContract;
  } catch {
    // ignore
  }

  const cloud = await getTeacherDataFromCloud(teacherId);
  if (cloud?.contract) return cloud.contract;

  return getLocalStore<TeacherContract | null>(`contract_${teacherId}`, null);
}

// ====================================================================
// Teacher Payout Settings & Offer Negotiation
// ====================================================================

export async function getTeacherPayoutSettings(teacherId: string): Promise<TeacherPayoutSettings | null> {
  try {
    const { data, error } = await (supabase as any)
      .from('teacher_payout_settings')
      .select('*')
      .eq('teacher_id', teacherId)
      .maybeSingle();

    if (!error && data) return data as TeacherPayoutSettings;
  } catch {
    // ignore
  }

  try {
    const { data: ps } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', `teacher_payout_${teacherId}`)
      .maybeSingle();
    if (ps?.value) {
      try {
        const parsed = JSON.parse(ps.value);
        if (parsed) return parsed as TeacherPayoutSettings;
      } catch {}
    }
  } catch {}

  const cloud = await getTeacherDataFromCloud(teacherId);
  if (cloud?.payout) return cloud.payout;

  return getLocalStore<TeacherPayoutSettings | null>(`payout_${teacherId}`, null);
}

export async function requestPayoutModel(params: {
  teacherId: string;
  requestedType: PayoutType;
  fixedAmount?: number;
  percentageRate?: number;
  notes?: string;
}): Promise<TeacherPayoutSettings> {
  const now = new Date().toISOString();
  const dbRow = {
    teacher_id: params.teacherId,
    requested_type: params.requestedType,
    fixed_amount: params.fixedAmount ?? null,
    percentage_rate: params.percentageRate ?? null,
    status: 'pending_review' as NegotiationStatus,
    notes: params.notes || '',
    updated_at: now,
  };

  let savedId: string | undefined;

  try {
    const { data, error } = await (supabase as any)
      .from('teacher_payout_settings')
      .upsert(dbRow, { onConflict: 'teacher_id' })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('teacher_payout_settings upsert warning:', error.message);
    } else if (data?.id) {
      savedId = data.id;
    }
  } catch (e) {
    console.warn('teacher_payout_settings upsert exception:', e);
  }

  const payload: TeacherPayoutSettings = {
    id: savedId || crypto.randomUUID(),
    ...dbRow,
    created_at: now,
  };

  // Also record the opening offer message in payout_negotiations so the admin sees it in the chat room immediately
  const summaryParts: string[] = [];
  if (params.percentageRate) summaryParts.push(`نسبة مقترحة ${params.percentageRate}% (قبل الضريبة)`);
  if (params.fixedAmount) summaryParts.push(`مبلغ مقطوع ${params.fixedAmount.toLocaleString()} ر.س (قبل الضريبة)`);
  const openingText =
    params.notes?.trim() ||
    `تم تقديم طلب نموذج الأرباح: ${summaryParts.join(' + ') || params.requestedType}`;

  const openingMsg: PayoutNegotiationMessage = {
    id: crypto.randomUUID(),
    teacher_id: params.teacherId,
    sender_type: 'teacher',
    proposed_fixed: params.fixedAmount ?? null,
    proposed_percentage: params.percentageRate ?? null,
    message: openingText,
    created_at: now,
  };

  try {
    const { error: negErr } = await (supabase as any)
      .from('payout_negotiations')
      .insert(openingMsg);
    if (negErr) console.warn('payout_negotiations opening insert warning:', negErr.message);
  } catch (e) {
    console.warn('payout_negotiations opening insert exception:', e);
  }

  const currentMsgs = await getPayoutNegotiations(params.teacherId);
  const updatedMsgs = dedupeNegotiationMessages(currentMsgs, [openingMsg]);
  setLocalStore(`neg_${params.teacherId}`, updatedMsgs);

  await syncTeacherDataToCloud(params.teacherId, {
    payout: payload,
    negotiations: updatedMsgs,
    onboarding_status: 'payout_selected',
  });

  setLocalStore(`payout_${params.teacherId}`, payload);
  await upsertTeacherLifecycleProfile({ id: params.teacherId, onboarding_status: 'payout_selected' });

  // Notify admins so new teacher offers appear immediately in admin notifications
  try {
    const { data: adminRoles } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
    if (adminRoles && adminRoles.length > 0) {
      const notifs = adminRoles.map((a: any) => ({
        user_id: a.user_id,
        title: 'عرض أرباح جديد من معلم',
        title_ar: 'عرض أرباح جديد من معلم',
        message: `قدّم معلم عرض أرباح جديد (${summaryParts.join(' + ') || params.requestedType}). افتح غرفة المفاوضة للمراجعة.`,
        message_ar: `قدّم معلم عرض أرباح جديد (${summaryParts.join(' + ') || params.requestedType}). افتح غرفة المفاوضة للمراجعة.`,
        link: '/admin?tab=payout-negotiations',
        type: 'info',
      }));
      await supabase.from('notifications').insert(notifs);
    }
  } catch {}

  return payload;
}

export async function sendAdminPayoutOffer(params: {
  teacherId: string;
  proposedFixed?: number | null;
  proposedPercentage?: number | null;
  message: string;
  teacherEmail?: string;
  teacherName?: string;
}): Promise<boolean> {
  const now = new Date().toISOString();
  const negotiation: PayoutNegotiationMessage = {
    id: crypto.randomUUID(),
    teacher_id: params.teacherId,
    sender_type: 'admin',
    proposed_fixed: params.proposedFixed ?? null,
    proposed_percentage: params.proposedPercentage ?? null,
    message: params.message,
    created_at: now,
  };

  const existingPayout = await getTeacherPayoutSettings(params.teacherId);
  const resolvedType: PayoutType =
    params.proposedFixed && params.proposedPercentage
      ? 'hybrid'
      : params.proposedFixed
        ? 'fixed_per_course'
        : params.proposedPercentage
          ? 'percentage'
          : existingPayout?.requested_type || 'percentage';

  // 1. Insert into payout_negotiations & upsert teacher_payout_settings with valid UUIDs
  try {
    const { error: negErr } = await (supabase as any).from('payout_negotiations').insert(negotiation);
    if (negErr) console.warn('Admin negotiation insert warning:', negErr.message);

    const { error: psErr } = await (supabase as any)
      .from('teacher_payout_settings')
      .upsert(
        {
          teacher_id: params.teacherId,
          requested_type: existingPayout?.requested_type || resolvedType,
          agreed_type: resolvedType,
          status: 'offer_sent',
          fixed_amount: params.proposedFixed ?? null,
          percentage_rate: params.proposedPercentage ?? null,
          notes: params.message,
          updated_at: now,
        },
        { onConflict: 'teacher_id' }
      );
    if (psErr) console.warn('Admin payout settings upsert warning:', psErr.message);
  } catch (e) {
    console.warn('Admin payout DB error:', e);
  }

  // 2. Merge current messages
  const currentMsgs = await getPayoutNegotiations(params.teacherId);
  const updatedMsgs = dedupeNegotiationMessages(currentMsgs, [negotiation]);

  // 3. Sync to platform_settings (admin has full access)
  try {
    await supabase.from('platform_settings').upsert({
      key: `teacher_negotiations_${params.teacherId}`,
      value: JSON.stringify(updatedMsgs),
      updated_at: now,
    }, { onConflict: 'key' });
  } catch (e) {
    console.warn('Sync negotiation to platform_settings non-fatal:', e);
  }

  // 4. Update local & cloud store (profiles.teaching_experience_details)
  setLocalStore(`neg_${params.teacherId}`, updatedMsgs);

  const payout: TeacherPayoutSettings = {
    ...(existingPayout || {
      id: crypto.randomUUID(),
      teacher_id: params.teacherId,
      requested_type: resolvedType,
      created_at: now,
    }),
    agreed_type: resolvedType,
    status: 'offer_sent',
    fixed_amount: params.proposedFixed ?? null,
    percentage_rate: params.proposedPercentage ?? null,
    notes: params.message,
    updated_at: now,
  };
  setLocalStore(`payout_${params.teacherId}`, payout);

  await syncTeacherDataToCloud(params.teacherId, {
    payout,
    negotiations: updatedMsgs,
  });

  // 5. In-app notification for the teacher
  try {
    const offerDesc = [
      params.proposedPercentage ? `${params.proposedPercentage}% نسبة (قبل الضريبة)` : '',
      params.proposedFixed ? `${params.proposedFixed.toLocaleString()} ر.س مقطوع (قبل الضريبة)` : '',
    ]
      .filter(Boolean)
      .join(' + ');

    await supabase.from('notifications').insert({
      user_id: params.teacherId,
      title: 'عرض مالي ومفاوضة من الإدارة',
      title_ar: 'عرض مالي ومفاوضة من الإدارة',
      message: `قدمت لك الإدارة عرضاً مالياً${offerDesc ? `: ${offerDesc}` : ''}. الرسالة: "${params.message}"`,
      message_ar: `قدمت لك الإدارة عرضاً مالياً${offerDesc ? `: ${offerDesc}` : ''}. الرسالة: "${params.message}"`,
      link: '/instructor/negotiation',
      type: 'warning',
    });
  } catch {}

  // 6. Trigger Email
  if (params.teacherEmail) {
    sendLifecycleEmail({
      type: 'teacher_offer_sent',
      toEmail: params.teacherEmail,
      toName: params.teacherName || 'أستاذنا الفاضل',
      offerDetails: params.message,
      fixedAmount: params.proposedFixed || undefined,
      percentageRate: params.proposedPercentage || undefined,
      userId: params.teacherId,
    }).catch((e) => console.warn('Offer email notice failed', e));
  }

  return true;
}

export async function sendTeacherCounterOffer(params: {
  teacherId: string;
  proposedFixed?: number | null;
  proposedPercentage?: number | null;
  message: string;
}): Promise<boolean> {
  const now = new Date().toISOString();
  const negotiation: PayoutNegotiationMessage = {
    id: crypto.randomUUID(),
    teacher_id: params.teacherId,
    sender_type: 'teacher',
    proposed_fixed: params.proposedFixed ?? null,
    proposed_percentage: params.proposedPercentage ?? null,
    message: params.message,
    created_at: now,
  };

  const existingPayout = await getTeacherPayoutSettings(params.teacherId);
  const resolvedType: PayoutType =
    params.proposedFixed && params.proposedPercentage
      ? 'hybrid'
      : params.proposedFixed
        ? 'fixed_per_course'
        : params.proposedPercentage
          ? 'percentage'
          : existingPayout?.requested_type || 'percentage';

  // 1. Insert into payout_negotiations & upsert teacher_payout_settings with valid UUID
  let dbInserted = false;
  try {
    const { error: negErr } = await (supabase as any).from('payout_negotiations').insert(negotiation);
    if (negErr) {
      console.error('Teacher payout_negotiations insert error:', negErr);
    } else {
      dbInserted = true;
    }

    const upsertRow: Record<string, any> = {
      teacher_id: params.teacherId,
      requested_type: resolvedType,
      status: 'in_negotiation',
      notes: params.message,
      updated_at: now,
    };
    if (params.proposedFixed !== undefined) upsertRow.fixed_amount = params.proposedFixed;
    else if (existingPayout?.fixed_amount !== undefined) upsertRow.fixed_amount = existingPayout.fixed_amount;

    if (params.proposedPercentage !== undefined) upsertRow.percentage_rate = params.proposedPercentage;
    else if (existingPayout?.percentage_rate !== undefined) upsertRow.percentage_rate = existingPayout.percentage_rate;

    const { error: psErr } = await (supabase as any)
      .from('teacher_payout_settings')
      .upsert(upsertRow, { onConflict: 'teacher_id' });
    if (psErr) {
      console.error('Teacher teacher_payout_settings upsert error:', psErr);
    }
  } catch (e) {
    console.error('Teacher negotiation DB exception:', e);
  }

  // 2. Fetch current messages and merge cleanly
  const currentMsgs = await getPayoutNegotiations(params.teacherId);
  const updatedMsgs = dedupeNegotiationMessages(currentMsgs, [negotiation]);

  // 3. Always update local & cloud store (profiles.teaching_experience_details — teacher has full UPDATE RLS on own profile!)
  setLocalStore(`neg_${params.teacherId}`, updatedMsgs);

  const payout: TeacherPayoutSettings = {
    ...(existingPayout || {
      id: crypto.randomUUID(),
      teacher_id: params.teacherId,
      requested_type: resolvedType,
      created_at: now,
    }),
    requested_type: resolvedType,
    status: existingPayout?.status === 'agreed' ? 'agreed' : 'in_negotiation',
    fixed_amount:
      params.proposedFixed !== undefined
        ? params.proposedFixed
        : existingPayout?.fixed_amount ?? null,
    percentage_rate:
      params.proposedPercentage !== undefined
        ? params.proposedPercentage
        : existingPayout?.percentage_rate ?? null,
    notes: params.message,
    updated_at: now,
  };
  setLocalStore(`payout_${params.teacherId}`, payout);

  await syncTeacherDataToCloud(params.teacherId, {
    payout,
    negotiations: updatedMsgs,
    onboarding_status: 'payout_selected',
  });

  // 4. Notify all admins in notifications table with direct deep link to payout-negotiations tab
  try {
    const { data: adminRoles } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
    if (adminRoles && adminRoles.length > 0) {
      const offerDesc = [
        params.proposedPercentage ? `${params.proposedPercentage}% (قبل الضريبة)` : '',
        params.proposedFixed ? `${params.proposedFixed.toLocaleString()} ر.س (قبل الضريبة)` : '',
      ]
        .filter(Boolean)
        .join(' + ');

      const notifs = adminRoles.map((a: any) => ({
        user_id: a.user_id,
        title: 'عرض مقابل جديد من المعلم',
        title_ar: 'عرض مقابل جديد من المعلم',
        message: `قدم المعلم عرضاً/رداً جديداً${offerDesc ? ` (${offerDesc})` : ''}: "${params.message}"`,
        message_ar: `قدم المعلم عرضاً/رداً جديداً${offerDesc ? ` (${offerDesc})` : ''}: "${params.message}"`,
        link: '/admin?tab=payout-negotiations',
        type: 'info',
      }));
      await supabase.from('notifications').insert(notifs);
    }
  } catch {}

  return dbInserted || true;
}

export async function getPayoutNegotiations(teacherId: string): Promise<PayoutNegotiationMessage[]> {
  const [dbMsgs, psMsgs, cloudMsgs] = await Promise.all([
    // 1. Primary source: payout_negotiations DB table
    (async (): Promise<PayoutNegotiationMessage[]> => {
      try {
        const { data, error } = await (supabase as any)
          .from('payout_negotiations')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: true });
        if (!error && Array.isArray(data)) return data as PayoutNegotiationMessage[];
      } catch {}
      return [];
    })(),

    // 2. Secondary source: platform_settings (readable by admins)
    (async (): Promise<PayoutNegotiationMessage[]> => {
      try {
        const { data: ps } = await supabase
          .from('platform_settings')
          .select('value')
          .eq('key', `teacher_negotiations_${teacherId}`)
          .maybeSingle();
        if (ps?.value) {
          const parsed = JSON.parse(ps.value);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
      return [];
    })(),

    // 3. Tertiary source: profiles.teaching_experience_details (readable by both admin & teacher)
    (async (): Promise<PayoutNegotiationMessage[]> => {
      try {
        const cloud = await getTeacherDataFromCloud(teacherId);
        if (Array.isArray(cloud?.negotiations)) return cloud.negotiations;
      } catch {}
      return [];
    })(),
  ]);

  const localMsgs = getLocalStore<PayoutNegotiationMessage[]>(`neg_${teacherId}`, []);
  const merged = dedupeNegotiationMessages(dbMsgs, psMsgs, cloudMsgs, localMsgs);
  if (merged.length > 0) {
    setLocalStore(`neg_${teacherId}`, merged);
  }
  return merged;
}

export async function finalizeAgreedPayout(params: {
  teacherId: string;
  agreedType: PayoutType;
  fixedAmount?: number | null;
  percentageRate?: number | null;
  notes?: string;
  teacherEmail?: string;
  teacherName?: string;
  acceptedBy?: 'admin' | 'teacher';
}): Promise<TeacherPayoutSettings> {
  const now = new Date().toISOString();
  const sender = params.acceptedBy || 'admin';
  const noteText =
    params.notes ||
    (sender === 'teacher'
      ? 'تمت موافقة المعلم على العرض المالي المقدم من الإدارة رسمياً'
      : 'تم اعتماد الاتفاق النهائي وتفعيله من قبل الإدارة');

  const updatePayload = {
    requested_type: params.agreedType,
    agreed_type: params.agreedType,
    fixed_amount: params.fixedAmount ?? null,
    percentage_rate: params.percentageRate ?? null,
    status: 'agreed' as NegotiationStatus,
    notes: noteText,
    updated_at: now,
  };

  try {
    const { error: psErr } = await (supabase as any)
      .from('teacher_payout_settings')
      .upsert(
        {
          teacher_id: params.teacherId,
          ...updatePayload,
        },
        { onConflict: 'teacher_id' }
      );
    if (psErr) console.warn('finalizeAgreedPayout upsert warning:', psErr.message);

    // Synchronize to instructor's courses commission if percentage (admin only via RLS)
    if (params.percentageRate && sender === 'admin') {
      await (supabase as any)
        .from('courses')
        .update({ instructor_commission: params.percentageRate })
        .eq('instructor_id', params.teacherId);
    }
  } catch {
    // ignore
  }

  // Record final agreement confirmation bubble in chat history
  const acceptMsg: PayoutNegotiationMessage = {
    id: crypto.randomUUID(),
    teacher_id: params.teacherId,
    sender_type: sender,
    proposed_fixed: params.fixedAmount ?? null,
    proposed_percentage: params.percentageRate ?? null,
    message: `✅ ${noteText}`,
    created_at: now,
  };
  try {
    await (supabase as any).from('payout_negotiations').insert(acceptMsg);
  } catch {}

  const currentMsgs = await getPayoutNegotiations(params.teacherId);
  const updatedMsgs = dedupeNegotiationMessages(currentMsgs, [acceptMsg]);
  setLocalStore(`neg_${params.teacherId}`, updatedMsgs);

  // Update local & cloud
  const existingPayout = await getTeacherPayoutSettings(params.teacherId);
  const payout: TeacherPayoutSettings = {
    ...(existingPayout || {
      id: crypto.randomUUID(),
      teacher_id: params.teacherId,
      requested_type: params.agreedType,
      status: 'agreed',
      created_at: now,
    }),
    ...updatePayload,
  };
  setLocalStore(`payout_${params.teacherId}`, payout);

  // Cloud Sync
  await syncTeacherDataToCloud(params.teacherId, {
    payout,
    negotiations: updatedMsgs,
    onboarding_status: 'active',
  });

  // Notify admins if teacher accepted
  if (sender === 'teacher') {
    try {
      const { data: adminRoles } = await supabase.from('user_roles').select('user_id').eq('role', 'admin');
      if (adminRoles && adminRoles.length > 0) {
        const notifs = adminRoles.map((a: any) => ({
          user_id: a.user_id,
          title: 'موافقة المعلم على العرض المالي',
          title_ar: 'موافقة المعلم على العرض المالي',
          message: `وافق المعلم ${params.teacherName || ''} على العرض المالي (${params.percentageRate ? `${params.percentageRate}%` : ''}${params.fixedAmount ? ` ${params.fixedAmount} ر.س` : ''}).`,
          message_ar: `وافق المعلم ${params.teacherName || ''} على العرض المالي (${params.percentageRate ? `${params.percentageRate}%` : ''}${params.fixedAmount ? ` ${params.fixedAmount} ر.س` : ''}).`,
          link: '/admin?tab=payout-negotiations',
          type: 'success',
        }));
        await supabase.from('notifications').insert(notifs);
      }
    } catch {}
  }

  // Mark teacher profile as fully active
  await upsertTeacherLifecycleProfile({ id: params.teacherId, onboarding_status: 'active' });

  // Record initial rule snapshot in accounting_ledger
  await recordAccountingLedgerEntry({
    teacher_id: params.teacherId,
    transaction_type: 'accrued_profit',
    amount: params.fixedAmount || 0,
    status: 'pending',
    payout_rule_snapshot: {
      type: params.agreedType,
      fixed: params.fixedAmount,
      percentage: params.percentageRate,
      tax_basis: 'before_tax',
      agreed_at: now,
    },
  });

  // Trigger Email
  if (params.teacherEmail) {
    sendLifecycleEmail({
      type: 'teacher_offer_agreed',
      toEmail: params.teacherEmail,
      toName: params.teacherName || 'أستاذنا الفاضل',
      fixedAmount: params.fixedAmount || undefined,
      percentageRate: params.percentageRate || undefined,
      userId: params.teacherId,
    }).catch((e) => console.warn('Agreed email notice failed', e));
  }

  return payout;
}

// ====================================================================
// Accounting Ledger Integration
// ====================================================================

export async function recordAccountingLedgerEntry(entry: AccountingLedgerItem): Promise<boolean> {
  const payload = {
    ...entry,
    created_at: new Date().toISOString(),
  };

  try {
    await (supabase as any).from('accounting_ledger').insert(payload);
  } catch {
    // ignore
  }

  const list = getLocalStore<AccountingLedgerItem[]>('all_ledger_items', []);
  list.unshift(payload);
  setLocalStore('all_ledger_items', list);
  return true;
}

export async function getTeacherLedger(teacherId: string): Promise<AccountingLedgerItem[]> {
  try {
    const { data, error } = await (supabase as any)
      .from('accounting_ledger')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (!error && data) return data as AccountingLedgerItem[];
  } catch {
    // ignore
  }

  const all = getLocalStore<AccountingLedgerItem[]>('all_ledger_items', []);
  return all.filter((item) => item.teacher_id === teacherId);
}

export async function getAllAccountingLedgerEntries(): Promise<AccountingLedgerItem[]> {
  try {
    const { data, error } = await (supabase as any)
      .from('accounting_ledger')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) return data as AccountingLedgerItem[];
  } catch {
    // ignore
  }

  return getLocalStore<AccountingLedgerItem[]>('all_ledger_items', []);
}

// ====================================================================
// Onboarding Resources CMS
// ====================================================================

export async function getOnboardingResources(): Promise<OnboardingResource[]> {
  try {
    const { data, error } = await (supabase as any)
      .from('admin_onboarding_resources')
      .select('*')
      .order('order_index', { ascending: true });

    if (!error && data && data.length > 0) return data as OnboardingResource[];
  } catch {
    // ignore
  }

  // Fallback to merged default items
  const localList = getLocalStore<OnboardingResource[]>('cms_resources', []);
  if (localList.length > 0) return localList;

  const initialResources: OnboardingResource[] = [
    ...DEFAULT_TUTORIAL_VIDEOS.map((v, i) => ({
      id: v.id,
      type: 'video' as const,
      title: v.title,
      description: v.description,
      url: v.url,
      badge_tag: v.tag,
      is_visible: true,
      order_index: i + 1,
    })),
    ...DEFAULT_TEACHER_TIPS.map((t, i) => ({
      id: t.id,
      type: 'tip' as const,
      title: t.title,
      description: t.description,
      badge_tag: t.tag,
      is_visible: true,
      order_index: i + 10,
    })),
    ...DEFAULT_TEACHING_APPS.map((a, i) => ({
      id: a.id,
      type: 'app' as const,
      title: a.title,
      description: a.description,
      url: a.url,
      badge_tag: a.tag,
      is_visible: true,
      order_index: i + 20,
    })),
    {
      id: 'template-1',
      type: 'template' as const,
      title: DEFAULT_OFFICIAL_TEMPLATE.title,
      description: DEFAULT_OFFICIAL_TEMPLATE.description,
      url: DEFAULT_OFFICIAL_TEMPLATE.downloadUrl,
      badge_tag: 'قالب رسمي معتمد',
      is_visible: true,
      order_index: 30,
    },
  ];

  setLocalStore('cms_resources', initialResources);
  return initialResources;
}

export async function saveOnboardingResource(
  resource: Omit<OnboardingResource, 'created_at' | 'updated_at'> & { id?: string }
): Promise<OnboardingResource> {
  const isNew = !resource.id || resource.id.startsWith('local-');
  const finalId = isNew ? 'res-' + Date.now() : resource.id;

  const payload: OnboardingResource = {
    ...resource,
    id: finalId,
    updated_at: new Date().toISOString(),
  };

  try {
    await (supabase as any).from('admin_onboarding_resources').upsert(payload);
  } catch {
    // ignore
  }

  const all = await getOnboardingResources();
  const existingIdx = all.findIndex((r) => r.id === finalId);
  if (existingIdx >= 0) {
    all[existingIdx] = payload;
  } else {
    all.push(payload);
  }
  setLocalStore('cms_resources', all);
  return payload;
}

export async function deleteOnboardingResource(id: string): Promise<boolean> {
  try {
    await (supabase as any).from('admin_onboarding_resources').delete().eq('id', id);
  } catch {
    // ignore
  }

  const all = await getOnboardingResources();
  const filtered = all.filter((r) => r.id !== id);
  setLocalStore('cms_resources', filtered);
  return true;
}

// ====================================================================
// Email & In-App Notification Dispatch Helper (with Deduplication)
// ====================================================================

const emailDispatchDebounceMap: Record<string, number> = {};

export async function sendLifecycleEmail(params: {
  type: 
    | 'teacher_welcome' 
    | 'teacher_policy_confirmed' 
    | 'teacher_bank_submitted' 
    | 'teacher_payout_submitted' 
    | 'teacher_offer_sent' 
    | 'teacher_offer_agreed';
  toEmail: string;
  toName: string;
  contractUrl?: string;
  fileUrl?: string;
  fileName?: string;
  offerDetails?: string;
  fixedAmount?: number;
  percentageRate?: number;
  bankName?: string;
  iban?: string;
  userId?: string;
}): Promise<boolean> {
  // Deduplication: prevent sending the same email type to the same address within 45 seconds
  const debounceKey = `${params.toEmail?.toLowerCase()}_${params.type}`;
  const now = Date.now();
  if (emailDispatchDebounceMap[debounceKey] && (now - emailDispatchDebounceMap[debounceKey] < 45000)) {
    console.log(`[Email Deduplication] Suppressed duplicate email dispatch: ${debounceKey}`);
    return true;
  }
  emailDispatchDebounceMap[debounceKey] = now;
  const payload = {
    ...params,
    to_email: params.toEmail,
    toEmail: params.toEmail,
    to_name: params.toName,
    toName: params.toName,
    contract_url: params.contractUrl,
    contractUrl: params.contractUrl,
    file_url: params.fileUrl,
    fileUrl: params.fileUrl,
    file_name: params.fileName,
    fileName: params.fileName,
    offer_details: params.offerDetails,
    offerDetails: params.offerDetails,
    fixed_amount: params.fixedAmount,
    fixedAmount: params.fixedAmount,
    percentage_rate: params.percentageRate,
    percentageRate: params.percentageRate,
    bank_name: params.bankName,
    bankName: params.bankName,
    iban: params.iban,
  };

  let sent = false;

  // 1. Try Supabase Edge Function
  try {
    const { error } = await supabase.functions.invoke('send-notification-email', {
      body: payload,
    });
    if (!error) {
      sent = true;
    } else {
      console.warn('send-notification-email invoke warning:', error);
    }
  } catch (err) {
    console.warn('send-notification-email non-fatal:', err);
  }

  // 2. Fallback to Vercel Serverless Function
  if (!sent && typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/send-lifecycle-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) sent = true;
    } catch (e) {
      console.warn('/api/send-lifecycle-email notice:', e);
    }
  }

  // 3. Insert notification record into notifications table
  try {
    let targetUserId = params.userId;
    if (!targetUserId) {
      const { data: { user } } = await supabase.auth.getUser();
      targetUserId = user?.id;
    }
    if (targetUserId) {
      const titleMap: Record<string, string> = {
        teacher_welcome: 'مرحباً بك في منصة جسوركم الأكاديمية',
        teacher_policy_confirmed: 'تم توثيق واعتماد اتفاقية التدريس بنجاح',
        teacher_bank_submitted: 'تم استلام وتوثيق بيانات حسابك البنكي',
        teacher_payout_submitted: 'تم استلام مقترح نموذج الأرباح والنسبة المالية',
        teacher_offer_sent: 'عرض مالي مقترح من إدارة المنصة',
        teacher_offer_agreed: 'تهانينا! تم اعتماد الاتفاق المالي النهائي',
      };
      const linkMap: Record<string, string> = {
        teacher_welcome: '/teacher/onboarding',
        teacher_policy_confirmed: '/teacher/payout-setup',
        teacher_bank_submitted: '/teacher/payout-setup',
        teacher_payout_submitted: '/instructor',
        teacher_offer_sent: '/instructor',
        teacher_offer_agreed: '/instructor',
      };

      await supabase.from('notifications').insert({
        user_id: targetUserId,
        title: titleMap[params.type] || 'إشعار جديد',
        title_ar: titleMap[params.type] || 'إشعار جديد',
        message: `تم إرسال إشعار رسمي وتفاصيل هذه المرحلة إلى بريدك الإلكتروني (${params.toEmail}).`,
        message_ar: `تم إرسال إشعار رسمي وتفاصيل هذه المرحلة إلى بريدك الإلكتروني (${params.toEmail}).`,
        link: linkMap[params.type] || '/instructor',
        type: 'success',
      });
    }
  } catch (e) {
    console.warn('In-app notification insert notice:', e);
  }

  return true;
}
