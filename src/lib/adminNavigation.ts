import {
  LayoutDashboard,
  Users,
  UserCheck,
  UserCog,
  GraduationCap,
  Eye,
  Percent,
  BookOpen,
  CheckCircle2,
  Package,
  MessagesSquare,
  Video,
  CalendarClock,
  DollarSign,
  Activity,
  ShieldAlert,
  CreditCard,
  Wallet,
  FileText,
  Landmark,
  Send,
  RotateCcw,
  Ticket,
  Building2,
  School,
  Headphones,
  Workflow,
  MessageSquare,
  Bot,
  BrainCircuit,
  TrendingUp,
  ShieldCheck,
  Settings,
  User,
  type LucideIcon,
} from 'lucide-react';

export type AdminTabId =
  | 'overview'
  | 'comprehensive-users'
  | 'users'
  | 'user-insights'
  | 'instructor-detail'
  | 'student-detail'
  | 'courses'
  | 'course-approvals'
  | 'bundles'
  | 'communities'
  | 'requests'
  | 'payments'
  | 'live-payments'
  | 'abandoned-payments'
  | 'payment-methods'
  | 'monthly-installments'
  | 'financial-dashboard'
  | 'taxes'
  | 'accounting'
  | 'withdrawals'
  | 'coupons'
  | 'universities'
  | 'colleges'
  | 'majors'
  | 'students-by-major'
  | 'reports'
  | 'notifications'
  | 'logs'
  | 'general'
  | 'settings'
  | 'support'
  | 'instructor-settings'
  | 'instructor-payouts'
  | 'student-refunds'
  | 'terms'
  | 'nelc'
  | 'capture-attempts'
  | 'workflow'
  | 'video-analytics'
  | 'instructor-specialties'
  | 'preview-students'
  | 'ai-control'
  | 'mega-ai-ops'
  | 'teachers-onboarding'
  | 'payout-negotiations';

export type AdminDepartmentId =
  | 'people'
  | 'courses'
  | 'finance'
  | 'academic'
  | 'operations'
  | 'system';

export interface AdminDepartmentDef {
  id: AdminDepartmentId;
  label: { ar: string; en: string };
  shortLabel: { ar: string; en: string };
  description: { ar: string; en: string };
  icon: LucideIcon;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  badgeBg: string;
  quickIds: AdminTabId[];
}

export interface AdminToolDef {
  id: AdminTabId;
  department: AdminDepartmentId | 'home';
  label: { ar: string; en: string };
  description: { ar: string; en: string };
  icon: LucideIcon;
  keywords: string[];
  dailyEssential?: boolean;
  alertKey?: 'approvals' | 'requests' | 'withdrawals' | 'support' | 'abandoned' | 'captures' | 'pendingNegotiations';
}

export const ADMIN_DEPARTMENTS: AdminDepartmentDef[] = [
  {
    id: 'people',
    label: { ar: 'الطلاب والمعلمون', en: 'Students & Teachers' },
    shortLabel: { ar: 'المستخدمون', en: 'People' },
    description: {
      ar: 'إدارة الحسابات، انضمام المعلمين وعقودهم، ملفات الطلاب، وطلاب المعاينة.',
      en: 'Manage accounts, teacher onboarding & contracts, student profiles, and preview leads.',
    },
    icon: Users,
    accentBg: 'bg-blue-500/10',
    accentText: 'text-blue-600 dark:text-blue-400',
    accentBorder: 'border-blue-500/25',
    badgeBg: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    quickIds: ['comprehensive-users', 'teachers-onboarding', 'preview-students'],
  },
  {
    id: 'courses',
    label: { ar: 'الدورات والمحتوى', en: 'Courses & Content' },
    shortLabel: { ar: 'الدورات', en: 'Courses' },
    description: {
      ar: 'إنشاء الدورات، اعتماد دورات المعلمين، البكجات، مجتمعات الدورات، وإحصائيات الفيديو.',
      en: 'Manage courses, approvals, bundles, course communities, and video analytics.',
    },
    icon: BookOpen,
    accentBg: 'bg-emerald-500/10',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    accentBorder: 'border-emerald-500/25',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    quickIds: ['courses', 'course-approvals', 'bundles'],
  },
  {
    id: 'finance',
    label: { ar: 'المالية والمدفوعات', en: 'Finance & Payments' },
    shortLabel: { ar: 'المالية', en: 'Finance' },
    description: {
      ar: 'المدفوعات، الأقساط، المصاريف، دفتر الحسابات، مستحقات المعلمين، السحوبات والكوبونات.',
      en: 'Payments, installments, financial dashboard, ledger, teacher payouts, withdrawals & coupons.',
    },
    icon: Wallet,
    accentBg: 'bg-amber-500/10',
    accentText: 'text-amber-600 dark:text-amber-400',
    accentBorder: 'border-amber-500/25',
    badgeBg: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    quickIds: ['payments', 'financial-dashboard', 'withdrawals'],
  },
  {
    id: 'academic',
    label: { ar: 'الجامعات والتخصصات', en: 'Universities & Majors' },
    shortLabel: { ar: 'الجامعات', en: 'Academic' },
    description: {
      ar: 'إدارة الجامعات والجهات التعليمية، الكليات، التخصصات وتوزيع الطلاب عليها.',
      en: 'Manage universities, colleges, academic majors, and student distribution.',
    },
    icon: Building2,
    accentBg: 'bg-indigo-500/10',
    accentText: 'text-indigo-600 dark:text-indigo-400',
    accentBorder: 'border-indigo-500/25',
    badgeBg: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    quickIds: ['universities', 'colleges', 'majors'],
  },
  {
    id: 'operations',
    label: { ar: 'الدعم والعمليات والذكاء', en: 'Support, Ops & AI' },
    shortLabel: { ar: 'الدعم والذكاء', en: 'Ops & AI' },
    description: {
      ar: 'محادثات الدعم، طلبات الدورات المخصصة، سير العمل، الإشعارات، ومراكز الذكاء الاصطناعي.',
      en: 'Support chats, custom requests, workflow, broadcast notifications, and AI control hubs.',
    },
    icon: Headphones,
    accentBg: 'bg-purple-500/10',
    accentText: 'text-purple-600 dark:text-purple-400',
    accentBorder: 'border-purple-500/25',
    badgeBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
    quickIds: ['support', 'requests', 'ai-control'],
  },
  {
    id: 'system',
    label: { ar: 'التقارير والأمان والإعدادات', en: 'Reports, Security & Settings' },
    shortLabel: { ar: 'النظام والأمان', en: 'System' },
    description: {
      ar: 'التقارير الشاملة، حماية الفيديو وتصوير الشاشة، سجلات النظام، تكامل NELC والإعدادات.',
      en: 'Exportable reports, screen-capture protection, audit logs, NELC compliance, and settings.',
    },
    icon: ShieldCheck,
    accentBg: 'bg-rose-500/10',
    accentText: 'text-rose-600 dark:text-rose-400',
    accentBorder: 'border-rose-500/25',
    badgeBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    quickIds: ['reports', 'capture-attempts', 'general'],
  },
];

export const ADMIN_TOOLS: AdminToolDef[] = [
  // Home
  {
    id: 'overview',
    department: 'home',
    label: { ar: 'الرئيسية', en: 'Overview' },
    description: { ar: 'نظرة سريعة على أهم الأرقام، المهام العاجلة، وأقسام الإدارة.', en: 'Quick overview of live KPIs, urgent tasks, and admin workspaces.' },
    icon: LayoutDashboard,
    keywords: ['رئيسية', 'نظرة عامة', 'ملخص', 'home', 'overview', 'dashboard'],
  },

  // 1. People (9 tools)
  {
    id: 'comprehensive-users',
    department: 'people',
    label: { ar: 'دليل المستخدمين الشامل', en: 'Comprehensive Users Hub' },
    description: { ar: 'جميع المعلمين والطلاب في مكان واحد مع الشهادات والمقررات والمحادثة المباشرة.', en: 'All teachers and students in one 360° hub with certificates and direct chat.' },
    icon: Users,
    keywords: ['دليل', 'شامل', 'طلاب', 'معلمين', 'مستخدمين', 'شهادات', 'مهام', 'comprehensive', 'directory'],
    dailyEssential: true,
  },
  {
    id: 'users',
    department: 'people',
    label: { ar: 'إدارة الحسابات والصلاحيات', en: 'Accounts & Roles' },
    description: { ar: 'تعديل أدوار المستخدمين، الحظر، التفعيل، وحذف الحسابات.', en: 'Manage user accounts, role assignments, bans, and deletions.' },
    icon: UserCheck,
    keywords: ['حسابات', 'صلاحيات', 'أدوار', 'حظر', 'حذف', 'users', 'roles', 'ban'],
  },
  {
    id: 'teachers-onboarding',
    department: 'people',
    label: { ar: 'انضمام المعلمين والعقود', en: 'Teachers Onboarding' },
    description: { ar: 'متابعة تسجيل المعلمين الجدد، توثيق الآيبان البنكي، العقود الرقمية وقالب الشرح.', en: 'Track teacher onboarding, verify IBAN bank accounts, signed contracts, and templates.' },
    icon: Landmark,
    keywords: ['انضمام', 'معلمين', 'بنك', 'آيبان', 'عقد', 'عقود', 'قالب', 'onboarding', 'iban', 'contract'],
    dailyEssential: true,
  },
  {
    id: 'instructor-detail',
    department: 'people',
    label: { ar: 'ملف المعلم بالتفصيل', en: 'Instructor Deep Profile' },
    description: { ar: 'عرض دورات المعلم، أرباحه، طلابه، وتقييماته بالتفصيل.', en: 'Detailed instructor profile with courses, revenue, students, and ratings.' },
    icon: UserCog,
    keywords: ['معلم', 'تفصيل', 'ملف', 'دكتور', 'instructor', 'detail', 'teacher'],
  },
  {
    id: 'instructor-specialties',
    department: 'people',
    label: { ar: 'تخصصات المعلمين', en: 'Instructor Specialties' },
    description: { ar: 'إدارة التخصصات الأكاديمية المعتمدة للكادر التعليمي.', en: 'Manage approved academic specialties for instructors.' },
    icon: GraduationCap,
    keywords: ['تخصصات', 'معلمين', 'كادر', 'specialties'],
  },
  {
    id: 'instructor-settings',
    department: 'people',
    label: { ar: 'سياسات وإعدادات المعلمين', en: 'Instructor Settings' },
    description: { ar: 'ضبط نسب العمولة الافتراضية، فيديو الترحيب، وشروط انضمام المعلمين.', en: 'Configure default commission rates, welcome video, and onboarding policies.' },
    icon: Percent,
    keywords: ['عمولة', 'نسبة', 'إعدادات المعلمين', 'سياسات المعلمين', 'commission', 'instructor settings'],
  },
  {
    id: 'student-detail',
    department: 'people',
    label: { ar: 'ملف الطالب بالتفصيل', en: 'Student Deep Profile' },
    description: { ar: 'سجل تسجيلات الطالب، مدفوعاته، تقدمه في الدروس، وشهاداته.', en: 'Full student record: enrollments, payments, progress, and certificates.' },
    icon: GraduationCap,
    keywords: ['طالب', 'ملف', 'سجل', 'تسجيلات', 'student', 'detail'],
  },
  {
    id: 'preview-students',
    department: 'people',
    label: { ar: 'طلاب المعاينة (الفرص البيعية)', en: 'Preview Students (Leads)' },
    description: { ar: 'الطلاب الذين شاهدوا الفيديو المجاني مع بيانات التواصل ونسبة التحويل.', en: 'Students who watched free preview videos with contact details and conversion metrics.' },
    icon: Eye,
    keywords: ['معاينة', 'مجاني', 'فرص', 'مبيعات', 'تسويق', 'preview', 'leads'],
  },
  {
    id: 'user-insights',
    department: 'people',
    label: { ar: 'تحليلات سلوك المستخدمين', en: 'User Behavior Insights' },
    description: { ar: 'أوقات النشاط، معدلات التفاعل، ورؤى استخدام المنصة.', en: 'Activity patterns, peak usage times, and user engagement insights.' },
    icon: TrendingUp,
    keywords: ['رؤى', 'سلوك', 'نشاط', 'تحليلات', 'insights'],
  },

  // 2. Courses & Content (6 tools)
  {
    id: 'courses',
    department: 'courses',
    label: { ar: 'إدارة الدورات والدروس', en: 'Courses & Lessons' },
    description: { ar: 'إنشاء وتعديل الدورات، الفصول، الفيديوهات، الأسعار والملفات.', en: 'Create and edit courses, chapters, lesson videos, prices, and attachments.' },
    icon: BookOpen,
    keywords: ['دورات', 'مقررات', 'دروس', 'فيديوهات', 'فصول', 'courses', 'lessons'],
    dailyEssential: true,
  },
  {
    id: 'course-approvals',
    department: 'courses',
    label: { ar: 'اعتماد دورات المعلمين', en: 'Course Approvals' },
    description: { ar: 'مراجعة الدورات الجديدة المرسلة من المعلمين والموافقة على نشرها.', en: 'Review and approve new courses submitted by instructors.' },
    icon: CheckCircle2,
    keywords: ['اعتماد', 'موافقة', 'نشر', 'مراجعة', 'approvals'],
    dailyEssential: true,
    alertKey: 'approvals',
  },
  {
    id: 'bundles',
    department: 'courses',
    label: { ar: 'البكجات والحزم الدراسية', en: 'Course Bundles' },
    description: { ar: 'إنشاء باقات دورات مخفضة وضبط قواعد ميزة «أنشئ بكجك».', en: 'Create discounted course bundles and configure Build-Your-Bundle rules.' },
    icon: Package,
    keywords: ['بكجات', 'باقات', 'حزم', 'عروض', 'bundles', 'packages'],
  },
  {
    id: 'communities',
    department: 'courses',
    label: { ar: 'مجتمعات وقروبات الدورات', en: 'Course Communities' },
    description: { ar: 'متابعة وإدارة قروبات الشات والاستطلاعات التفاعلية لكل دورة.', en: 'Monitor and moderate interactive group chats and polls for every course.' },
    icon: MessagesSquare,
    keywords: ['مجتمعات', 'قروبات', 'شات', 'استطلاع', 'communities', 'chat'],
  },
  {
    id: 'video-analytics',
    department: 'courses',
    label: { ar: 'إحصائيات الفيديو والتخزين', en: 'Video Analytics' },
    description: { ar: 'معدلات مشاهدة الدروس واستهلاك مساحة التخزين والبث.', en: 'Lesson watch time, streaming usage, and storage analytics.' },
    icon: Video,
    keywords: ['فيديو', 'مشاهدة', 'تخزين', 'بث', 'video', 'analytics', 'storage'],
  },
  {
    id: 'terms',
    department: 'courses',
    label: { ar: 'الفصول والشروط الأكاديمية', en: 'Academic Terms' },
    description: { ar: 'تنظيم الفصول الدراسية والتقويم الجامعي وسياسات التسجيل.', en: 'Manage academic semesters, calendars, and registration terms.' },
    icon: CalendarClock,
    keywords: ['فصول', 'ترم', 'شروط', 'تقويم', 'terms', 'semester'],
  },

  // 3. Finance & Payments (12 tools)
  {
    id: 'payments',
    department: 'finance',
    label: { ar: 'سجل المدفوعات', en: 'Payments Log' },
    description: { ar: 'جميع عمليات الدفع الناجحة والمعلقة والفاشلة مع إمكانية التفعيل اليدوي.', en: 'All paid, pending, and failed transactions with manual verification tools.' },
    icon: DollarSign,
    keywords: ['مدفوعات', 'دفع', 'فواتير', 'إنماء', 'بطاقة', 'payments', 'invoices'],
    dailyEssential: true,
  },
  {
    id: 'live-payments',
    department: 'finance',
    label: { ar: 'إشعارات الدفع الفورية', en: 'Live Payment Alerts' },
    description: { ar: 'متابعة حية ومباشرة لعمليات الدفع والاشتراكات لحظة حدوثها.', en: 'Real-time live stream of incoming payments and enrollments.' },
    icon: Activity,
    keywords: ['فوري', 'مباشر', 'تنبيهات الدفع', 'live', 'alerts'],
  },
  {
    id: 'abandoned-payments',
    department: 'finance',
    label: { ar: 'الدفع المهجور (+24 ساعة)', en: 'Abandoned Payments' },
    description: { ar: 'عمليات الدفع غير المكتملة مع أدوات تذكير الطلاب لاستكمال الشراء.', en: 'Unfinished checkout sessions (24h+) with student reminder tools.' },
    icon: ShieldAlert,
    keywords: ['مهجور', 'معلق', 'سلة', 'تذكير', 'abandoned'],
    alertKey: 'abandoned',
  },
  {
    id: 'payment-methods',
    department: 'finance',
    label: { ar: 'طرق وبوابات الدفع', en: 'Payment Methods' },
    description: { ar: 'التحكم بطرق الدفع المفعّلة لكل دورة (بنك، أبل باي، تقسيط).', en: 'Enable or customize available payment gateways per course.' },
    icon: CreditCard,
    keywords: ['بوابات', 'طرق الدفع', 'مدى', 'أبل باي', 'فيزا', 'methods', 'gateways'],
  },
  {
    id: 'monthly-installments',
    department: 'finance',
    label: { ar: 'الأقساط الشهرية', en: 'Monthly Installments' },
    description: { ar: 'إدارة خطط التقسيط الشهرية ومتابعة استحقاقات الطلاب.', en: 'Manage monthly installment plans and track student payment schedules.' },
    icon: CalendarClock,
    keywords: ['أقساط', 'تقسيط', 'شهري', 'دفعات', 'installments'],
  },
  {
    id: 'financial-dashboard',
    department: 'finance',
    label: { ar: 'لوحة الإيرادات والمصاريف', en: 'Financial Dashboard' },
    description: { ar: 'ملخص الأرباح، الإيرادات، المصاريف التشغيلية وصافي الربح.', en: 'Executive overview of revenue, expenses, and net profit margins.' },
    icon: Wallet,
    keywords: ['مصاريف', 'إيرادات', 'ربح', 'مالية', 'financial', 'expenses', 'revenue'],
  },
  {
    id: 'taxes',
    department: 'finance',
    label: { ar: 'الضريبة وإدارة الضرائب', en: 'Taxes Management' },
    description: { ar: 'إضافة وتعديل الضرائب (الاسم والنسبة) لتطبيقها تلقائياً على دفتر الحسابات والأرباح وغرفة المفاوضة.', en: 'Configure platform taxes (name & rate) applied across ledger, earnings & negotiations.' },
    icon: Percent,
    keywords: ['ضريبة', 'ضرائب', 'قيمة مضافة', 'نسبة الضريبة', 'tax', 'taxes', 'vat'],
    dailyEssential: true,
  },
  {
    id: 'accounting',
    department: 'finance',
    label: { ar: 'دفتر الحسابات', en: 'Accounting Ledger' },
    description: { ar: 'القيود المحاسبية التفصيلية لجميع الحركات المالية في المنصة.', en: 'Detailed credit and debit accounting ledger for all transactions.' },
    icon: FileText,
    keywords: ['دفتر', 'محاسبة', 'قيود', 'حسابات', 'accounting', 'ledger'],
  },
  {
    id: 'payout-negotiations',
    department: 'finance',
    label: { ar: 'مفاوضات أرباح المعلمين', en: 'Payout Negotiations' },
    description: { ar: 'غرفة المفاوضة المالية مع المعلمين (نسبة / مبلغ مقطوع / هجين).', en: 'Negotiate and finalize teacher payout models (percentage, fixed, or hybrid).' },
    icon: Landmark,
    keywords: ['مفاوضة', 'مفاوضات', 'عرض مالي', 'نسبة', 'مقطوع', 'negotiations'],
    alertKey: 'pendingNegotiations',
  },
  {
    id: 'instructor-payouts',
    department: 'finance',
    label: { ar: 'دفع أجور المعلمين', en: 'Instructor Payouts' },
    description: { ar: 'مراجعة مستحقات المعلمين، نسخ الآيبان، وتسجيل التحويلات البنكية.', en: 'Audit instructor dues, copy verified IBANs, and settle bank payouts.' },
    icon: Wallet,
    keywords: ['أجور', 'رواتب', 'مستحقات المعلمين', 'تحويل', 'آيبان', 'payouts'],
  },
  {
    id: 'withdrawals',
    department: 'finance',
    label: { ar: 'طلبات السحب', en: 'Withdrawal Requests' },
    description: { ar: 'اعتماد أو رفض طلبات سحب الأرباح المقدمة من المعلمين.', en: 'Approve or reject teacher profit withdrawal requests.' },
    icon: Send,
    keywords: ['سحب', 'طلبات السحب', 'حوالة', 'withdrawals'],
    alertKey: 'withdrawals',
  },
  {
    id: 'student-refunds',
    department: 'finance',
    label: { ar: 'استرداد الطلبة المنسحبين', en: 'Student Refunds' },
    description: { ar: 'معالجة طلبات استرجاع المبالغ للطلاب المنسحبين وفق السياسة.', en: 'Process cancellation refunds for withdrawn students.' },
    icon: RotateCcw,
    keywords: ['استرداد', 'استرجاع', 'منسحب', 'إلغاء', 'refunds'],
  },
  {
    id: 'coupons',
    department: 'finance',
    label: { ar: 'كوبونات الخصم', en: 'Discount Coupons' },
    description: { ar: 'إنشاء أكواد الخصم وتحديد نسبتها والدورات المرتبطة بها.', en: 'Create and track promotional discount codes and usage limits.' },
    icon: Ticket,
    keywords: ['كوبون', 'كوبونات', 'خصم', 'كود', 'تخفيض', 'coupons', 'promo', 'discount'],
  },

  // 4. Academic Structure (4 tools)
  {
    id: 'universities',
    department: 'academic',
    label: { ar: 'الجهات والجامعات', en: 'Universities' },
    description: { ar: 'إضافة وتعديل الجامعات والجهات التعليمية المسجلة في المنصة.', en: 'Add and manage universities and partner educational institutions.' },
    icon: Building2,
    keywords: ['جامعات', 'جهات', 'مؤسسات', 'universities'],
  },
  {
    id: 'colleges',
    department: 'academic',
    label: { ar: 'الكليات', en: 'Colleges' },
    description: { ar: 'إدارة الكليات وربطها بالجامعات المعتمدة.', en: 'Manage colleges under each registered university.' },
    icon: School,
    keywords: ['كليات', 'كلية', 'colleges'],
  },
  {
    id: 'majors',
    department: 'academic',
    label: { ar: 'التخصصات', en: 'Majors' },
    description: { ar: 'إدارة التخصصات الدراسية وربطها بالكليات والدورات.', en: 'Manage academic majors and link them to colleges and courses.' },
    icon: GraduationCap,
    keywords: ['تخصصات', 'تخصص', 'مسار', 'majors'],
  },
  {
    id: 'students-by-major',
    department: 'academic',
    label: { ar: 'الطلاب حسب التخصص', en: 'Students by Major' },
    description: { ar: 'عرض توزيع وأعداد الطلاب على كل جامعة وكلية وتخصص.', en: 'View student distribution across universities, colleges, and majors.' },
    icon: Users,
    keywords: ['توزيع', 'تخصص', 'طلاب حسب', 'students by major'],
  },

  // 5. Operations, Support & AI (6 tools)
  {
    id: 'support',
    department: 'operations',
    label: { ar: 'محادثات الدعم الفني', en: 'Support Chats' },
    description: { ar: 'الرد المباشر على استفسارات ومشاكل الطلاب والمعلمين.', en: 'Reply live to student and instructor support conversations.' },
    icon: Headphones,
    keywords: ['دعم', 'محادثات', 'شكاوى', 'مساعدة', 'support', 'chats'],
    dailyEssential: true,
    alertKey: 'support',
  },
  {
    id: 'requests',
    department: 'operations',
    label: { ar: 'طلبات الدورات المخصصة', en: 'Custom Course Requests' },
    description: { ar: 'مراجعة طلبات المواد الخاصة وإسنادها للمعلم المناسب.', en: 'Review custom course requests and assign them to teachers.' },
    icon: FileText,
    keywords: ['طلبات', 'مخصصة', 'مادة خاصة', 'requests'],
    alertKey: 'requests',
  },
  {
    id: 'workflow',
    department: 'operations',
    label: { ar: 'سير العمل والإنتاج', en: 'Workflow & Production' },
    description: { ar: 'تنسيق المهام بين السكرتارية وفريق الإنتاج والمعلمين.', en: 'Track production pipeline between staff, editors, and teachers.' },
    icon: Workflow,
    keywords: ['سير العمل', 'إنتاج', 'سكرتارية', 'مهام', 'workflow'],
  },
  {
    id: 'notifications',
    department: 'operations',
    label: { ar: 'الإشعارات والتعميمات', en: 'Broadcast Notifications' },
    description: { ar: 'إرسال تنبيهات وإشعارات جماعية للطلاب أو المعلمين.', en: 'Send targeted or platform-wide announcements and alerts.' },
    icon: MessageSquare,
    keywords: ['إشعارات', 'تنبيهات', 'تعميم', 'رسائل جماعية', 'notifications', 'broadcast'],
  },
  {
    id: 'ai-control',
    department: 'operations',
    label: { ar: 'مركز التحكم بالذكاء الاصطناعي', en: 'AI Control Center' },
    description: { ar: 'إدارة المساعد الذكي، التعليمات، قاعدة المعرفة والمستشار الإداري.', en: 'Manage AI assistants, prompts, knowledge base, and Master AI advisor.' },
    icon: Bot,
    keywords: ['ذكاء', 'اصطناعي', 'بوت', 'مساعد', 'ai', 'prompts', 'gemini'],
  },
  {
    id: 'mega-ai-ops',
    department: 'operations',
    label: { ar: 'غرفة العمليات والرادار الذكي', en: 'Mega AI Operations' },
    description: { ar: 'مراقبة الوكلاء الأذكياء وحالات الطوارئ والمخاطر لحظياً.', en: 'Monitor AI agents, platform radar, and emergency risk alerts.' },
    icon: BrainCircuit,
    keywords: ['رادار', 'عمليات', 'طوارئ', 'عصبي', 'mega', 'radar', 'ops'],
  },

  // 6. Reports, Security & Settings (6 tools)
  {
    id: 'reports',
    department: 'system',
    label: { ar: 'التقارير الشاملة', en: 'Reports & Exports' },
    description: { ar: 'استخراج وتصدير تقارير المبيعات والطلاب والدورات.', en: 'Generate and export comprehensive platform reports.' },
    icon: TrendingUp,
    keywords: ['تقارير', 'تصدير', 'إكسل', 'إحصائيات', 'reports', 'export'],
  },
  {
    id: 'capture-attempts',
    department: 'system',
    label: { ar: 'محاولات تصوير الشاشة', en: 'Screen Capture Attempts' },
    description: { ar: 'رصد محاولات تسجيل أو تصوير الفيديوهات المحمية لاتخاذ إجراء.', en: 'Track detected screen-recording attempts on protected videos.' },
    icon: ShieldAlert,
    keywords: ['تصوير', 'التقاط', 'تسجيل الشاشة', 'حماية', 'أمان', 'capture', 'drm'],
    alertKey: 'captures',
  },
  {
    id: 'logs',
    department: 'system',
    label: { ar: 'سجلات النظام والأمان', en: 'System Audit Logs' },
    description: { ar: 'سجل الأحداث الإدارية وتسجيلات الدخول والتعديلات الحساسة.', en: 'Audit trail of administrative actions and security events.' },
    icon: FileText,
    keywords: ['سجلات', 'سجل', 'أحداث', 'أمان', 'logs', 'audit'],
  },
  {
    id: 'nelc',
    department: 'system',
    label: { ar: 'التكامل مع المركز الوطني (NELC)', en: 'NELC Integration' },
    description: { ar: 'إعدادات الربط والامتثال لمعايير المركز الوطني للتعليم الإلكتروني.', en: 'National E-Learning Center (xAPI / LRS) compliance and diagnostics.' },
    icon: ShieldCheck,
    keywords: ['المركز الوطني', 'اعتماد', 'nelc', 'xapi', 'lrs'],
  },
  {
    id: 'general',
    department: 'system',
    label: { ar: 'الإعدادات العامة للمنصة', en: 'General Platform Settings' },
    description: { ar: 'وضع الصيانة، روابط التواصل، الشعار، وسياسات المنصة العامة.', en: 'Maintenance mode, social links, branding, and global settings.' },
    icon: Settings,
    keywords: ['إعدادات عامة', 'صيانة', 'شعار', 'روابط', 'تواصل', 'general', 'settings'],
  },
  {
    id: 'settings',
    department: 'system',
    label: { ar: 'إعدادات حسابي', en: 'My Account Settings' },
    description: { ar: 'تحديث بيانات حساب الأدمن وكلمة المرور وتفضيلات العرض.', en: 'Update your admin profile details, password, and display preferences.' },
    icon: User,
    keywords: ['حسابي', 'ملفي', 'كلمة المرور', 'account', 'profile', 'settings'],
  },
];

export const ADMIN_TOOL_MAP: Record<AdminTabId, AdminToolDef> = ADMIN_TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<AdminTabId, AdminToolDef>
);

export const ADMIN_DEPARTMENT_MAP: Record<AdminDepartmentId, AdminDepartmentDef> = ADMIN_DEPARTMENTS.reduce(
  (acc, dept) => {
    acc[dept.id] = dept;
    return acc;
  },
  {} as Record<AdminDepartmentId, AdminDepartmentDef>
);

export function getToolsByDepartment(deptId: AdminDepartmentId): AdminToolDef[] {
  return ADMIN_TOOLS.filter((t) => t.department === deptId);
}

export function isValidAdminTab(tab: string | null): tab is AdminTabId {
  return !!tab && tab in ADMIN_TOOL_MAP;
}

export function searchAdminTools(query: string): AdminToolDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return ADMIN_TOOLS.filter((t) => t.id !== 'overview');
  return ADMIN_TOOLS.filter((tool) => {
    const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
    return (
      tool.label.ar.toLowerCase().includes(q) ||
      tool.label.en.toLowerCase().includes(q) ||
      tool.description.ar.toLowerCase().includes(q) ||
      tool.description.en.toLowerCase().includes(q) ||
      tool.id.toLowerCase().includes(q) ||
      tool.keywords.some((k) => k.toLowerCase().includes(q)) ||
      (dept && (dept.label.ar.toLowerCase().includes(q) || dept.label.en.toLowerCase().includes(q)))
    );
  });
}

// LocalStorage persistence for admin pinned favorites and recent visits
const PINNED_STORAGE_KEY = 'josoor_admin_pinned_tabs_v1';
const RECENT_STORAGE_KEY = 'josoor_admin_recent_tabs_v1';

const DEFAULT_PINNED_TABS: AdminTabId[] = [
  'courses',
  'payments',
  'comprehensive-users',
  'course-approvals',
  'teachers-onboarding',
  'support',
];

export function getPinnedAdminTabs(): AdminTabId[] {
  try {
    const raw = localStorage.getItem(PINNED_STORAGE_KEY);
    if (!raw) return DEFAULT_PINNED_TABS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is AdminTabId => isValidAdminTab(id) && id !== 'overview');
    }
    return DEFAULT_PINNED_TABS;
  } catch {
    return DEFAULT_PINNED_TABS;
  }
}

export function savePinnedAdminTabs(tabs: AdminTabId[]): void {
  try {
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(tabs));
    window.dispatchEvent(new CustomEvent('admin-pinned-changed'));
  } catch {
    // ignore storage quota errors
  }
}

export function togglePinnedAdminTab(tabId: AdminTabId): AdminTabId[] {
  const current = getPinnedAdminTabs();
  const exists = current.includes(tabId);
  const next = exists ? current.filter((id) => id !== tabId) : [tabId, ...current].slice(0, 8);
  savePinnedAdminTabs(next);
  return next;
}

export function getRecentAdminTabs(): AdminTabId[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is AdminTabId => isValidAdminTab(id) && id !== 'overview').slice(0, 6);
    }
    return [];
  } catch {
    return [];
  }
}

export function recordRecentAdminTab(tabId: AdminTabId): void {
  if (tabId === 'overview') return;
  try {
    const current = getRecentAdminTabs().filter((id) => id !== tabId);
    const next = [tabId, ...current].slice(0, 6);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
