import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  ArrowDown,
  BadgeCheck,
  Banknote,
  BrainCircuit,
  CalendarCheck,
  Check,
  FileSignature,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  Mail,
  Percent,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAuth } from '@/contexts/AuthContext';
import { isValidEmail, normalizeEmail } from '@/lib/email';
import { DEFAULT_TEACHER_POLICIES, type PayoutType } from '@/lib/teacherLifecycleService';
import { DEFAULT_PERCENTAGE_RATE, submitTeacherJoin } from '@/lib/teacherJoinService';
import { cn } from '@/lib/utils';

// Swap these for the teacher promo video once it is rendered.
const PROMO_VIDEO_SRC = '/videos/josoorcom-intro.mp4';
const PROMO_POSTER_SRC = '/videos/josoorcom-intro-poster.jpg';

const COUNTRY_CODES = [
  { code: '+966', label: '🇸🇦 +966' },
  { code: '+962', label: '🇯🇴 +962' },
  { code: '+971', label: '🇦🇪 +971' },
  { code: '+965', label: '🇰🇼 +965' },
  { code: '+974', label: '🇶🇦 +974' },
  { code: '+973', label: '🇧🇭 +973' },
  { code: '+968', label: '🇴🇲 +968' },
  { code: '+20', label: '🇪🇬 +20' },
];

const TEACHING_YEARS = ['أقل من سنة', '1 - 3 سنوات', '3 - 5 سنوات', '5 - 10 سنوات', 'أكثر من 10 سنوات'];

const BENEFITS = [
  { icon: Percent, title: 'حتى 80% من كل اشتراك', text: 'أرباحك تكبر مع كل طالب جديد، بلا سقف.' },
  { icon: CalendarCheck, title: 'تحويل شهري ثابت', text: 'مستحقاتك تصل حسابك البنكي بحلول يوم 5 من كل شهر.' },
  { icon: ShieldCheck, title: 'محتواك محمي', text: 'حماية الفيديو ورصد محاولات تصوير الشاشة لكل دورة.' },
  { icon: Users, title: 'طلاب جاهزون', text: 'طلاب جامعات ينتظرون شرحاً أوضح لموادهم.' },
  { icon: BrainCircuit, title: 'أدوات ذكاء اصطناعي', text: 'مساعد ذكي، بنك أسئلة، وتحليلات تفاعل الطلاب.' },
  { icon: Video, title: 'دعم في التصوير', text: 'قالب رسمي ونصائح وتطبيقات تساعدك على إنتاج احترافي.' },
];

const STEPS = [
  { icon: FileSignature, title: 'سجّل ووقّع', text: 'صفحة واحدة: معلوماتك، أرباحك، والعقد. دقيقتان فقط.' },
  { icon: Video, title: 'صوّر دورتك', text: 'ارفع دروسك من لوحة المعلم، وفريقنا يراجعها ويعتمدها.' },
  { icon: Banknote, title: 'استلم أرباحك', text: 'تابع اشتراكات طلابك وأرباحك لحظة بلحظة.' },
];

const PAYOUT_OPTIONS: { id: PayoutType; title: string; text: string; icon: typeof Percent; badge?: string }[] = [
  { id: 'percentage', title: 'نسبة من المبيعات', text: 'نسبة من كل اشتراك، تكبر مع عدد الطلاب.', icon: Percent, badge: 'الأكثر اختياراً' },
  { id: 'fixed_per_course', title: 'مبلغ ثابت للدورة', text: 'مبلغ مقطوع مقابل إعداد الدورة وتسليمها.', icon: Banknote },
  { id: 'hybrid', title: 'هجين', text: 'مبلغ مقدّم + نسبة مستمرة من الاشتراكات.', icon: Layers },
];

const FAQS = [
  { q: 'من يملك المحتوى الذي أصوّره؟', a: 'أنت صاحب المحتوى، والعقد يمنح جسوركم حق النشر الحصري طوال مدة العقد فقط، فلا يُنشر في منصات أخرى دون إذن خطي.' },
  { q: 'متى وكيف أستلم أرباحي؟', a: 'تُحوَّل أرباحك حسب النموذج المتفق عليه بحلول اليوم الخامس من كل شهر إلى حسابك البنكي الموثّق. تضيف بياناتك البنكية من لوحة المعلم قبل أول تحويل.' },
  { q: 'هل النسبة نهائية؟', a: 'نسبة 80% هي العرض الافتراضي. إذا اخترت «أطلب عرضاً مختلفاً» يراجع فريقنا طلبك ويرسل لك عرضاً تتفاوض عليه من لوحة المعلم.' },
  { q: 'هل أحتاج معدات احترافية؟', a: 'لا. يكفي ميكروفون جيد وتطبيق تسجيل شاشة. نرسل لك بعد الانضمام القالب الرسمي وقائمة التطبيقات والنصائح.' },
  { q: 'هل أستطيع التدريس إلى جانب عملي؟', a: 'نعم، أغلب معلمينا يدرّسون في الجامعات أو المدارس. تصوّر دوراتك بالوقت الذي يناسبك.' },
];

const joinSchema = z
  .object({
    fullName: z.string().trim().min(3, 'الاسم يجب أن يكون 3 أحرف على الأقل').max(100),
    email: z
      .string()
      .min(1, 'البريد الإلكتروني مطلوب')
      .transform(normalizeEmail)
      .refine(isValidEmail, 'البريد الإلكتروني غير صحيح'),
    phone: z.string().trim().regex(/^\d{7,12}$/, 'رقم الجوال بالأرقام فقط (7 إلى 12 رقماً)'),
    password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل'),
    specialty: z.string().trim().min(2, 'اكتب تخصصك أو المواد التي تدرّسها'),
    teachingYears: z.string().min(1, 'اختر سنوات الخبرة'),
    bio: z.string().max(500, 'النبذة 500 حرف كحد أقصى'),
    payoutType: z.enum(['percentage', 'fixed_per_course', 'hybrid']),
    fixedAmount: z.string(),
    signedName: z.string().trim().min(3, 'اكتب اسمك الكامل للتوقيع'),
    agreed: z.literal(true, { errorMap: () => ({ message: 'يجب الموافقة على بنود العقد' }) }),
  })
  .superRefine((v, ctx) => {
    if (v.payoutType !== 'percentage' && !(Number(v.fixedAmount) > 0)) {
      ctx.addIssue({ code: 'custom', path: ['fixedAmount'], message: 'اكتب المبلغ الذي تقترحه للدورة' });
    }
    const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
    if (norm(v.signedName) !== norm(v.fullName)) {
      ctx.addIssue({ code: 'custom', path: ['signedName'], message: 'التوقيع يجب أن يطابق اسمك الكامل في الأعلى' });
    }
  });

type FieldErrors = Partial<Record<string, string>>;

const sar = (n: number) => new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 0 }).format(n);

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto mb-10">
      <span className="text-sm font-bold text-secondary">{eyebrow}</span>
      <h2 className="text-3xl md:text-4xl font-extrabold text-foreground mt-2">{title}</h2>
      {text && <p className="text-muted-foreground mt-3 leading-relaxed">{text}</p>}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive mt-1">{message}</p>;
}

export default function TeacherJoin() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const formRef = useRef<HTMLDivElement>(null);
  const videoSectionRef = useRef<HTMLDivElement>(null);

  // Earnings calculator
  const [calcStudents, setCalcStudents] = useState(60);
  const [calcPrice, setCalcPrice] = useState(150);
  const monthlyEarnings = Math.round(calcStudents * calcPrice * (DEFAULT_PERCENTAGE_RATE / 100));

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+966');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [teachingYears, setTeachingYears] = useState('');
  const [bio, setBio] = useState('');
  const [payoutType, setPayoutType] = useState<PayoutType>('percentage');
  const [fixedAmount, setFixedAmount] = useState('');
  const [wantsCustomOffer, setWantsCustomOffer] = useState(false);
  const [payoutNotes, setPayoutNotes] = useState('');
  const [signedName, setSignedName] = useState('');
  const [agreed, setAgreed] = useState(false);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [doneEmail, setDoneEmail] = useState<string | null>(null);

  const payoutSummary = useMemo(() => {
    const fixed = Number(fixedAmount) > 0 ? `${sar(Number(fixedAmount))} ر.س` : '(يُحدَّد)';
    if (payoutType === 'percentage') return `${DEFAULT_PERCENTAGE_RATE}% من كل اشتراك في دوراته`;
    if (payoutType === 'fixed_per_course') return `مبلغ ثابت قدره ${fixed} عن كل دورة مكتملة`;
    return `مبلغ مقدّم قدره ${fixed} عن كل دورة + ${DEFAULT_PERCENTAGE_RATE}% من الاشتراكات`;
  }, [payoutType, fixedAmount]);

  // Completion of each part, for the progress bar above the form.
  const partsDone = [
    fullName.trim().length >= 3 && isValidEmail(normalizeEmail(email)) && /^\d{7,12}$/.test(phone) && password.length >= 8 && specialty.trim().length >= 2 && !!teachingYears,
    payoutType === 'percentage' || Number(fixedAmount) > 0,
    agreed && signedName.trim().length >= 3,
  ];

  const scrollTo = (ref: React.RefObject<HTMLDivElement>) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const clearError = (key: string) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = joinSchema.safeParse({
      fullName, email, phone, password, specialty, teachingYears, bio, payoutType, fixedAmount, signedName, agreed,
    });
    if (!parsed.success) {
      const next: FieldErrors = {};
      parsed.error.errors.forEach((err) => {
        const key = String(err.path[0]);
        if (!next[key]) next[key] = err.message;
      });
      setErrors(next);
      toast.error('راجع الحقول المظللة باللون الأحمر');
      const firstKey = parsed.error.errors[0]?.path[0];
      if (firstKey) document.getElementById(`join-${String(firstKey)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    const result = await submitTeacherJoin({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password,
      phone: `${countryCode} ${phone}`,
      specialty: parsed.data.specialty,
      teachingYears,
      bio,
      payoutType,
      percentageRate: payoutType === 'fixed_per_course' ? undefined : DEFAULT_PERCENTAGE_RATE,
      fixedAmount: payoutType === 'percentage' ? undefined : Number(fixedAmount),
      wantsCustomOffer,
      payoutNotes,
      signedName: parsed.data.signedName,
    });
    setSubmitting(false);

    if ('message' in result) {
      toast.error(result.message);
      return;
    }
    if (result.hasSession) {
      toast.success('أهلاً بك في جسوركم! تم توقيع عقدك.');
      navigate('/instructor', { replace: true });
      return;
    }
    setDoneEmail(result.email);
    window.scrollTo({ top: formRef.current?.offsetTop ?? 0, behavior: 'smooth' });
  };

  const alreadyTeacher = !!user && (role === 'instructor' || role === 'admin');

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground">
      <Helmet>
        <title>انضم كمعلم - جسوركم</title>
        <meta name="description" content="علّم على جسوركم واربح حتى 80% من كل اشتراك. سجّل ووقّع عقدك في صفحة واحدة." />
      </Helmet>
      <Navbar />

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-teal-900 to-green-950 pt-28 pb-20">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 start-1/4 w-[28rem] h-[28rem] rounded-full bg-accent/20 blur-[100px]" />
          <div className="absolute bottom-0 end-0 w-[24rem] h-[24rem] rounded-full bg-secondary/20 blur-[100px]" />
        </div>
        <div className="container mx-auto px-4 relative z-10 grid lg:grid-cols-2 gap-12 items-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="text-center lg:text-start">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/15 border border-accent/40 text-accent text-sm font-semibold">
              <Sparkles className="w-4 h-4" /> للمعلمين والمحاضرين
            </span>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-white mt-6 leading-tight">
              شرحك يستحق أن يصل <span className="text-gradient-gold">لآلاف الطلاب</span>
            </h1>
            <p className="text-lg md:text-xl text-white/80 mt-5 leading-relaxed max-w-xl mx-auto lg:mx-0">
              انضم لمعلمي جسوركم، وحوّل خبرتك إلى دورات تصل لطلاب الجامعات، واربح حتى {DEFAULT_PERCENTAGE_RATE}% من كل اشتراك.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8 justify-center lg:justify-start">
              <Button size="lg" onClick={() => scrollTo(formRef)} className="bg-gradient-to-r from-accent to-warning text-foreground font-bold text-lg px-8 py-6 shadow-gold hover:scale-[1.02] transition-transform">
                ابدأ التسجيل الآن <ArrowDown className="w-5 h-5 ms-2" />
              </Button>
              <Button size="lg" variant="outline" onClick={() => scrollTo(videoSectionRef)} className="border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white text-lg px-8 py-6">
                <Play className="w-5 h-5 me-2" /> شاهد الفيديو
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 mt-8 justify-center lg:justify-start text-white/70 text-sm">
              {['صفحة واحدة ودقيقتان', 'عقد رقمي فوري', 'بدون رسوم انضمام'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5"><Check className="w-4 h-4 text-accent" /> {t}</span>
              ))}
            </div>
          </motion.div>

          <motion.div ref={videoSectionRef} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }} className="scroll-mt-28">
            <div className="rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-black/40 aspect-video">
              <video src={PROMO_VIDEO_SRC} poster={PROMO_POSTER_SRC} controls playsInline preload="metadata" className="w-full h-full object-cover" />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <SectionTitle eyebrow="ليش جسوركم؟" title="كل ما تحتاجه لتدرّس وتربح" text="أنت تركّز على الشرح، ونحن نتولى المنصة والطلاب والمدفوعات والحماية." />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {BENEFITS.map((b, i) => (
              <motion.div key={b.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center mb-4"><b.icon className="w-6 h-6" /></div>
                <h3 className="font-bold text-lg">{b.title}</h3>
                <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{b.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Earnings calculator */}
      <section className="py-20 bg-muted/40">
        <div className="container mx-auto px-4 max-w-4xl">
          <SectionTitle eyebrow="احسبها بنفسك" title="كم ممكن تربح شهرياً؟" />
          <div className="rounded-3xl border border-border bg-card p-6 md:p-10 grid md:grid-cols-2 gap-10 items-center">
            <div className="space-y-8">
              <div>
                <div className="flex justify-between mb-3"><Label>عدد الطلاب المشتركين شهرياً</Label><span className="font-bold text-secondary">{sar(calcStudents)}</span></div>
                <Slider value={[calcStudents]} min={5} max={500} step={5} onValueChange={([v]) => setCalcStudents(v)} />
              </div>
              <div>
                <div className="flex justify-between mb-3"><Label>سعر اشتراك الدورة</Label><span className="font-bold text-secondary">{sar(calcPrice)} ر.س</span></div>
                <Slider value={[calcPrice]} min={50} max={600} step={10} onValueChange={([v]) => setCalcPrice(v)} />
              </div>
            </div>
            <div className="text-center rounded-2xl bg-gradient-to-br from-emerald-950 via-teal-900 to-green-950 p-8">
              <p className="text-white/70 text-sm">أرباحك التقديرية شهرياً</p>
              <p className="text-5xl font-extrabold text-gradient-gold mt-3">{sar(monthlyEarnings)}</p>
              <p className="text-white/80 mt-1">ريال سعودي</p>
              <p className="text-white/50 text-xs mt-4">بنسبة {DEFAULT_PERCENTAGE_RATE}% من الاشتراكات. رقم تقديري للتوضيح فقط.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <SectionTitle eyebrow="كيف تبدأ؟" title="ثلاث خطوات فقط" />
          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {STEPS.map((s, i) => (
              <div key={s.title} className="relative rounded-2xl border border-border bg-card p-6 text-center">
                <span className="absolute -top-4 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 w-8 h-8 rounded-full bg-secondary text-secondary-foreground font-bold flex items-center justify-center">{i + 1}</span>
                <s.icon className="w-10 h-10 mx-auto text-secondary mt-3" />
                <h3 className="font-bold text-lg mt-4">{s.title}</h3>
                <p className="text-muted-foreground text-sm mt-2">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Join form */}
      <section className="py-20 bg-muted/40">
        <div ref={formRef} className="container mx-auto px-4 max-w-3xl scroll-mt-24">
          <SectionTitle eyebrow="انضم الآن" title="سجّل ووقّع عقدك في صفحة واحدة" text="بعد التوقيع تدخل مباشرة إلى لوحة المعلم. البيانات البنكية تضيفها لاحقاً قبل أول تحويل." />

          {alreadyTeacher ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <BadgeCheck className="w-12 h-12 text-secondary mx-auto" />
              <h3 className="text-xl font-bold mt-4">أنت مسجّل كمعلم بالفعل</h3>
              <Button asChild className="mt-6"><Link to="/instructor">اذهب إلى لوحة المعلم</Link></Button>
            </div>
          ) : doneEmail ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <Mail className="w-12 h-12 text-secondary mx-auto" />
              <h3 className="text-2xl font-bold mt-4">تم التسجيل وتوقيع العقد 🎉</h3>
              <p className="text-muted-foreground mt-3 leading-relaxed">
                أرسلنا رابط التفعيل إلى <span dir="ltr" className="font-semibold text-foreground">{doneEmail}</span>.
                <br />افتح الرابط ثم سجّل دخولك، وستجد عقدك ولوحة المعلم جاهزة.
              </p>
              <Button asChild className="mt-6"><Link to="/login">تسجيل الدخول</Link></Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {/* Progress */}
              <div className="sticky top-20 z-20 rounded-xl border border-border bg-card/95 backdrop-blur px-4 py-3 flex items-center gap-3 text-sm">
                {['معلوماتك', 'أرباحك', 'العقد'].map((label, i) => (
                  <div key={label} className="flex items-center gap-2 flex-1">
                    <span className={cn('w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0', partsDone[i] ? 'bg-secondary text-secondary-foreground' : 'bg-muted text-muted-foreground')}>
                      {partsDone[i] ? <Check className="w-3.5 h-3.5" /> : i + 1}
                    </span>
                    <span className={cn('font-semibold', partsDone[i] ? 'text-foreground' : 'text-muted-foreground')}>{label}</span>
                    {i < 2 && <span className="flex-1 h-px bg-border hidden sm:block" />}
                  </div>
                ))}
              </div>

              {/* 1. Info */}
              <div className="rounded-2xl border border-border bg-card p-6 md:p-8 space-y-5">
                <h3 className="text-xl font-bold flex items-center gap-2"><GraduationCap className="w-5 h-5 text-secondary" /> 1. معلوماتك</h3>
                <div className="grid md:grid-cols-2 gap-4">
                  <div id="join-fullName">
                    <Label htmlFor="fullName">الاسم الكامل</Label>
                    <Input id="fullName" value={fullName} autoComplete="name" onChange={(e) => { setFullName(e.target.value); clearError('fullName'); }} className={cn('mt-1.5', errors.fullName && 'border-destructive')} />
                    <FieldError message={errors.fullName} />
                  </div>
                  <div id="join-email">
                    <Label htmlFor="email">البريد الإلكتروني</Label>
                    <Input id="email" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); clearError('email'); }} className={cn('mt-1.5 text-start', errors.email && 'border-destructive')} />
                    <FieldError message={errors.email} />
                  </div>
                  <div id="join-phone">
                    <Label htmlFor="phone">رقم الجوال</Label>
                    <div className="flex gap-2 mt-1.5" dir="ltr">
                      <Select value={countryCode} onValueChange={setCountryCode}>
                        <SelectTrigger className="w-32 shrink-0"><SelectValue /></SelectTrigger>
                        <SelectContent>{COUNTRY_CODES.map((c) => <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>)}</SelectContent>
                      </Select>
                      <Input id="phone" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '')); clearError('phone'); }} className={cn(errors.phone && 'border-destructive')} placeholder="5XXXXXXXX" />
                    </div>
                    <FieldError message={errors.phone} />
                  </div>
                  <div id="join-password">
                    <Label htmlFor="password">كلمة المرور</Label>
                    <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); clearError('password'); }} className={cn('mt-1.5', errors.password && 'border-destructive')} placeholder="8 أحرف على الأقل" />
                    <FieldError message={errors.password} />
                  </div>
                  <div id="join-specialty">
                    <Label htmlFor="specialty">التخصص / المواد التي تدرّسها</Label>
                    <Input id="specialty" value={specialty} onChange={(e) => { setSpecialty(e.target.value); clearError('specialty'); }} className={cn('mt-1.5', errors.specialty && 'border-destructive')} placeholder="مثال: رياضيات، فيزياء 101" />
                    <FieldError message={errors.specialty} />
                  </div>
                  <div id="join-teachingYears">
                    <Label>سنوات الخبرة في التدريس</Label>
                    <Select value={teachingYears} onValueChange={(v) => { setTeachingYears(v); clearError('teachingYears'); }}>
                      <SelectTrigger className={cn('mt-1.5', errors.teachingYears && 'border-destructive')}><SelectValue placeholder="اختر" /></SelectTrigger>
                      <SelectContent>{TEACHING_YEARS.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
                    </Select>
                    <FieldError message={errors.teachingYears} />
                  </div>
                </div>
                <div id="join-bio">
                  <Label htmlFor="bio">نبذة قصيرة عنك <span className="text-muted-foreground font-normal">(اختياري)</span></Label>
                  <Textarea id="bio" rows={3} maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} className="mt-1.5" placeholder="خبرتك، الجامعة أو المدرسة التي تدرّس فيها، وأبرز إنجازاتك." />
                  <FieldError message={errors.bio} />
                </div>
              </div>

              {/* 2. Payout */}
              <div className="rounded-2xl border border-border bg-card p-6 md:p-8 space-y-5">
                <h3 className="text-xl font-bold flex items-center gap-2"><Banknote className="w-5 h-5 text-secondary" /> 2. كيف تحب تستلم أرباحك؟</h3>
                <div className="grid md:grid-cols-3 gap-3" role="radiogroup">
                  {PAYOUT_OPTIONS.map((o) => {
                    const active = payoutType === o.id;
                    return (
                      <button type="button" role="radio" aria-checked={active} key={o.id} onClick={() => { setPayoutType(o.id); clearError('fixedAmount'); }}
                        className={cn('relative text-start rounded-xl border-2 p-4 transition-colors', active ? 'border-secondary bg-secondary/5' : 'border-border hover:border-secondary/40')}>
                        {o.badge && <span className="absolute -top-2.5 end-3 text-[10px] font-bold px-2 py-0.5 rounded-full bg-accent text-accent-foreground">{o.badge}</span>}
                        <o.icon className={cn('w-6 h-6', active ? 'text-secondary' : 'text-muted-foreground')} />
                        <p className="font-bold mt-2">{o.title}</p>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{o.text}</p>
                      </button>
                    );
                  })}
                </div>

                {payoutType !== 'fixed_per_course' && (
                  <div className="rounded-xl bg-muted/60 p-4 text-sm flex items-center gap-2">
                    <Percent className="w-4 h-4 text-secondary shrink-0" /> النسبة المعروضة: <span className="font-bold text-secondary">{DEFAULT_PERCENTAGE_RATE}%</span> من كل اشتراك.
                  </div>
                )}
                {payoutType !== 'percentage' && (
                  <div id="join-fixedAmount" className="max-w-xs">
                    <Label htmlFor="fixedAmount">المبلغ الذي تقترحه للدورة (ر.س)</Label>
                    <Input id="fixedAmount" inputMode="numeric" dir="ltr" value={fixedAmount} onChange={(e) => { setFixedAmount(e.target.value.replace(/\D/g, '')); clearError('fixedAmount'); }} className={cn('mt-1.5 text-start', errors.fixedAmount && 'border-destructive')} placeholder="3000" />
                    <FieldError message={errors.fixedAmount} />
                  </div>
                )}

                <label className="flex items-start gap-3 cursor-pointer">
                  <Checkbox checked={wantsCustomOffer} onCheckedChange={(v) => setWantsCustomOffer(v === true)} className="mt-0.5" />
                  <span className="text-sm">أطلب عرضاً مختلفاً <span className="text-muted-foreground">— يراجع فريقنا طلبك ويرسل لك عرضاً تتفاوض عليه من لوحة المعلم، ولا يوقف تسجيلك.</span></span>
                </label>
                {wantsCustomOffer && (
                  <Textarea rows={2} value={payoutNotes} onChange={(e) => setPayoutNotes(e.target.value)} placeholder="اكتب ما تقترحه (اختياري)" maxLength={500} />
                )}
              </div>

              {/* 3. Contract */}
              <div className="rounded-2xl border border-border bg-card p-6 md:p-8 space-y-5">
                <h3 className="text-xl font-bold flex items-center gap-2"><FileSignature className="w-5 h-5 text-secondary" /> 3. العقد</h3>
                <div className="rounded-xl border border-border bg-background max-h-[28rem] overflow-y-auto p-5 md:p-6 text-sm leading-7">
                  <p className="text-center font-extrabold text-base">اتفاقية انضمام معلم — منصة جسوركم</p>
                  <p className="text-center text-xs text-muted-foreground">الإصدار v1.0</p>
                  <p className="mt-4">
                    تُبرم هذه الاتفاقية بين <b>منصة جسوركم</b> والمعلم/ة{' '}
                    <b className="text-secondary">{fullName.trim() || '__________'}</b>، المتخصص/ة في{' '}
                    <b className="text-secondary">{specialty.trim() || '__________'}</b>، ويوافق فيها الطرفان على البنود التالية:
                  </p>
                  <ol className="list-decimal ps-5 mt-3 space-y-2">
                    {DEFAULT_TEACHER_POLICIES.map((p) => (
                      <li key={p.id}><b>{p.title}:</b> {p.summary}</li>
                    ))}
                    <li><b>نموذج الأرباح المطلوب:</b> <span className="text-secondary font-semibold">{payoutSummary}</span>{wantsCustomOffer && '، مع طلب عرض مخصص يُتفق عليه لاحقاً'}. يصبح النموذج نهائياً بعد اعتماده من إدارة المنصة.</li>
                  </ol>
                  <p className="mt-4 text-muted-foreground text-xs">يُرسل لك العقد الموقّع بصيغة PDF على بريدك الإلكتروني، ويمكنك تنزيله في أي وقت من لوحة المعلم.</p>
                </div>

                <label id="join-agreed" className="flex items-start gap-3 cursor-pointer">
                  <Checkbox checked={agreed} onCheckedChange={(v) => { setAgreed(v === true); clearError('agreed'); }} className="mt-0.5" />
                  <span className="text-sm">قرأت بنود الاتفاقية وأوافق عليها، وأقرّ بأن كتابة اسمي أدناه توقيع إلكتروني ملزم.</span>
                </label>
                <FieldError message={errors.agreed} />

                <div id="join-signedName" className="max-w-md">
                  <Label htmlFor="signedName">التوقيع: اكتب اسمك الكامل كما في الأعلى</Label>
                  <Input id="signedName" value={signedName} onChange={(e) => { setSignedName(e.target.value); clearError('signedName'); }} className={cn('mt-1.5 text-lg font-semibold italic', errors.signedName && 'border-destructive')} placeholder={fullName || 'الاسم الكامل'} />
                  <FieldError message={errors.signedName} />
                </div>
              </div>

              <Button type="submit" size="lg" disabled={submitting} className="w-full text-lg py-7 font-bold bg-gradient-to-r from-emerald-600 via-teal-500 to-secondary text-white shadow-green">
                {submitting ? <><Loader2 className="w-5 h-5 me-2 animate-spin" /> جاري التسجيل…</> : <><FileSignature className="w-5 h-5 me-2" /> وقّع وانضم لجسوركم</>}
              </Button>
              <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> لديك حساب؟ <Link to="/login" className="underline hover:text-foreground">سجّل دخولك</Link>
              </p>
            </form>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20">
        <div className="container mx-auto px-4 max-w-3xl">
          <SectionTitle eyebrow="أسئلة شائعة" title="عندك سؤال؟" />
          <Accordion type="single" collapsible className="space-y-3">
            {FAQS.map((f, i) => (
              <AccordionItem key={f.q} value={`faq-${i}`} className="rounded-xl border border-border bg-card px-5">
                <AccordionTrigger className="text-start font-bold hover:no-underline">{f.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <div className="text-center mt-10">
            <Button size="lg" onClick={() => scrollTo(formRef)} className="bg-gradient-to-r from-accent to-warning text-foreground font-bold px-8 shadow-gold">ابدأ التسجيل الآن</Button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
