import React from 'react';
import { Download, FileText, Landmark, User, GraduationCap, Wallet, FileCheck, Award, Info } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  buildTeacherContractPdf,
  type TeacherBankDetails,
  type TeacherCloudStore,
  type TeacherContract,
  type TeacherPayoutSettings,
} from '@/lib/teacherLifecycleService';

/** Everything the platform knows about one teacher, gathered by the onboarding screen. */
export interface TeacherFullRecord {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status: string;
  // A profiles row; its columns vary between environments.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  profile: Record<string, any>;
  store: TeacherCloudStore;
  contract?: TeacherContract | null;
  payout?: TeacherPayoutSettings | null;
  bank?: TeacherBankDetails | null;
}

export const DEGREES: Record<string, string> = {
  bachelor: 'بكالوريوس',
  masters_student: 'طالب ماجستير',
  masters: 'ماجستير',
  phd_student: 'طالب دكتوراه',
  phd: 'دكتوراه',
  assistant_professor: 'أستاذ مساعد',
  associate_professor: 'أستاذ مشارك',
  professor: 'أستاذ (بروفيسور)',
  specialist: 'مختص / خبرة مهنية',
};

const YEARS: Record<string, string> = {
  first: 'السنة الأولى',
  second: 'السنة الثانية',
  third: 'السنة الثالثة',
  fourth: 'السنة الرابعة',
  fifth: 'السنة الخامسة',
  masters: 'ماجستير',
  phd: 'دكتوراه',
};

const PAYOUT_TYPES: Record<string, string> = {
  percentage: 'نسبة من المبيعات',
  fixed_per_course: 'مبلغ ثابت لكل دورة',
  hybrid: 'مختلط (ثابت + نسبة)',
};

const PAYOUT_STATUS: Record<string, string> = {
  pending_review: 'بانتظار مراجعة الإدارة',
  offer_sent: 'أُرسل عرض للمعلم',
  in_negotiation: 'قيد التفاوض',
  agreed: 'تم الاتفاق',
};

const SOURCES: Record<string, string> = {
  join_page: 'صفحة «علّم معنا» (تسجيل كامل بصفحة واحدة)',
  signup_page: 'صفحة إنشاء الحساب (اختيار «معلم»)',
};

const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const yesNo = (v: unknown) => (v === true ? 'نعم' : v === false ? 'لا' : '');

function Row({ label, value, mono }: { label: string; value?: React.ReactNode; mono?: boolean }) {
  const empty = value === undefined || value === null || value === '';
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 border-b border-slate-100 last:border-0 text-xs">
      <span className="text-slate-500">{label}</span>
      <span className={`text-slate-900 break-words ${mono ? 'font-mono' : 'font-medium'} ${empty ? 'text-slate-400 font-normal' : ''}`}>
        {empty ? 'لم يُدخل' : value}
      </span>
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
        <Icon className="h-4 w-4 text-amber-600" />
        {title}
      </h4>
      {children}
    </section>
  );
}

export function TeacherFullProfileDialog({
  teacher,
  onOpenChange,
}: {
  teacher: TeacherFullRecord | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!teacher) return null;
  const p = teacher.profile;
  const s = teacher.store;
  const signup = s.signup;
  const pref = signup?.payout_preference;
  const contract = teacher.contract || s.contract || null;
  const payout = teacher.payout || s.payout || null;
  const bank = teacher.bank || s.bank || null;
  const certificates = s.certificates || [];
  const pendingCertTitles = (signup?.certificate_titles || []).filter(
    (t) => !certificates.some((c) => c.title === t),
  );

  const downloadContract = () => {
    if (!contract) return;
    const blob = buildTeacherContractPdf({
      teacherId: teacher.id,
      signedName: contract.signed_name,
      signedEmail: contract.signed_email,
      signedAt: contract.signed_at,
      ipAddress: contract.ip_address,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `عقد_${teacher.name}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-slate-50 text-slate-900" dir="rtl">
        <DialogHeader className="text-start">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
            {teacher.name}
            {signup && <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">{SOURCES[signup.source]}</Badge>}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            كل ما أدخله المعلم عند التسجيل وبعده، في مكان واحد.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 md:grid-cols-2">
          <Section title="الحساب والتواصل" icon={User}>
            <Row label="الاسم الكامل" value={p.full_name} />
            <Row label="الاسم بالعربية" value={p.full_name_ar} />
            <Row label="البريد الإلكتروني" value={teacher.email} mono />
            <Row label="رقم الجوال" value={p.phone} mono />
            <Row label="تاريخ إنشاء الحساب" value={fmtDate(p.created_at)} />
            <Row label="مصدر التسجيل" value={signup ? SOURCES[signup.source] : ''} />
            <Row label="كيف عرف بالمنصة" value={p.referral_source} />
            <Row label="قبول سياسات المنصة" value={yesNo(p.has_accepted_policies)} />
          </Section>

          <Section title="البيانات الشخصية" icon={Info}>
            <Row label="الجنس" value={p.gender} />
            <Row label="تاريخ الميلاد" value={p.date_of_birth} />
            <Row label="الجنسية" value={p.nationality} />
            <Row label="بلد ومدينة الإقامة" value={p.residence_country} />
            <Row label="رقم الهوية" value={p.national_id} mono />
            <Row label="اللغة المفضلة" value={p.preferred_language} />
          </Section>

          <Section title="المؤهلات والخبرة" icon={GraduationCap}>
            <Row label="التخصص" value={p.specialty || signup?.specialty} />
            <Row label="الحالة الأكاديمية" value={DEGREES[p.academic_degree] || p.academic_degree || (signup?.academic_degree && DEGREES[signup.academic_degree])} />
            <Row label="سنة التدريس" value={YEARS[p.teaching_year] || p.teaching_year} />
            <Row label="سنوات الخبرة" value={p.teaching_experience_years || signup?.teaching_years} />
            <Row label="المؤسسة التعليمية" value={p.institution_name} />
            <Row label="الحالة التعليمية" value={p.education_status} />
            <Row label="موعد البدء المتاح" value={p.availability_to_start} />
            <Row label="عدد الطلاب المتوقع" value={p.expected_students_count} />
            <Row label="يقدم خدمات بحثية" value={yesNo(p.offers_research_services)} />
          </Section>

          <Section title="النبذة وتفاصيل الخبرة" icon={FileText}>
            <p className="text-[11px] text-slate-500 mb-1">النبذة التعريفية</p>
            <p className="text-xs leading-6 whitespace-pre-line text-slate-900 mb-3">{p.bio || signup?.bio || <span className="text-slate-400">لم يُدخل</span>}</p>
            <p className="text-[11px] text-slate-500 mb-1">تفاصيل الخبرة</p>
            <p className="text-xs leading-6 whitespace-pre-line text-slate-900">{s.experience_details || <span className="text-slate-400">لم يُدخل</span>}</p>
          </Section>

          <Section title="العقد والتوقيع" icon={FileCheck}>
            {contract ? (
              <>
                <Row label="الاسم الموقّع" value={contract.signed_name} />
                <Row label="بريد التوقيع" value={contract.signed_email} mono />
                <Row label="تاريخ التوقيع" value={fmtDate(contract.signed_at)} />
                <Row label="نسخة السياسات" value={contract.policy_version} />
                <Button size="sm" variant="outline" onClick={downloadContract} className="mt-3 h-8 text-xs border-slate-300">
                  <Download className="h-3.5 w-3.5 me-1.5" />
                  تنزيل العقد PDF
                </Button>
              </>
            ) : (
              <p className="text-xs text-slate-500">لم يوقّع العقد بعد.</p>
            )}
          </Section>

          <Section title="الأرباح المطلوبة" icon={Wallet}>
            <Row label="النموذج المطلوب" value={PAYOUT_TYPES[payout?.requested_type || pref?.type || '']} />
            <Row label="النسبة" value={(payout?.percentage_rate ?? pref?.percentage_rate) != null ? `${payout?.percentage_rate ?? pref?.percentage_rate}%` : ''} />
            <Row label="المبلغ الثابت" value={(payout?.fixed_amount ?? pref?.fixed_amount) != null ? `${payout?.fixed_amount ?? pref?.fixed_amount} ر.س` : ''} />
            <Row label="يطلب عرضاً مخصصاً" value={pref ? yesNo(pref.wants_custom_offer) : ''} />
            <Row label="ملاحظات المعلم" value={payout?.notes || pref?.notes} />
            <Row label="حالة الاتفاق" value={PAYOUT_STATUS[payout?.status || '']} />
            <Row label="النموذج المتفق عليه" value={PAYOUT_TYPES[payout?.agreed_type || '']} />
          </Section>

          <Section title="الحساب البنكي" icon={Landmark}>
            {bank ? (
              <>
                <Row label="البنك" value={bank.bank_name} />
                <Row label="الفرع" value={bank.branch_name} />
                <Row label="رقم الحساب" value={bank.account_number} mono />
                <Row label="الآيبان" value={bank.iban} mono />
                <Row label="SWIFT" value={bank.swift_code} mono />
                <Row label="التوثيق" value={bank.verified_by_admin ? 'موثّق' : 'قيد الفحص'} />
              </>
            ) : (
              <p className="text-xs text-slate-500">لم تُدخل البيانات البنكية بعد.</p>
            )}
          </Section>

          <Section title={`الشهادات (${certificates.length})`} icon={Award}>
            {certificates.length === 0 && pendingCertTitles.length === 0 && (
              <p className="text-xs text-slate-500">لا توجد شهادات مرفوعة.</p>
            )}
            <ul className="space-y-1.5">
              {certificates.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2 text-xs">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.title}</span>
                    <span className="block truncate text-[10px] text-slate-500">{c.file_name} · {fmtDate(c.uploaded_at)}</span>
                  </span>
                  {c.file_url && (
                    <a href={c.file_url} download={c.file_name || c.title} target="_blank" rel="noreferrer" className="shrink-0 text-amber-700 font-bold hover:underline">
                      فتح
                    </a>
                  )}
                </li>
              ))}
              {pendingCertTitles.map((t) => (
                <li key={t} className="rounded-lg border border-dashed border-slate-300 p-2 text-xs text-slate-500">
                  {t} — أرفقها عند التسجيل وتُرفع عند أول دخول له من نفس الجهاز
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
