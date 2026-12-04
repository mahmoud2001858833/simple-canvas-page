import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useUnreadMessages } from '@/hooks/useUnreadMessages';
import { openChatWidget } from '@/components/ai-assistant/chatWidgetControl';
import {
  GraduationCap,
  LayoutDashboard,
  BookOpen,
  Calendar,
  TrendingUp,
  Award,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  FileText,
  Users,
  DollarSign,
  MessageSquare,
  Building2,
  School,
  Headphones,
  Percent,
  X,
  Menu,
  CheckCircle,
  ShieldAlert,
  UserCheck,
  Wallet,
  Landmark,
  UserCog,
  Send,
  Ticket,
  GraduationCap as StudentIcon,
  Workflow,
  Video,
  Eye,
  Sparkles,
  Trophy,
  CalendarDays,
  ClipboardList,
  MessagesSquare,
  HelpCircle,
  Activity,
  CreditCard,
  ChevronDown,
  CalendarClock,
  RotateCcw,
  Bot,
  BrainCircuit,
  Package,
  Search,
  Star,
} from 'lucide-react';
import { Inbox, IdCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { useEffect, useMemo, useState } from 'react';
import { getGroups, ITEM_HELP } from '@/lib/dashboardHelp';
import {
  ADMIN_DEPARTMENTS,
  ADMIN_TOOL_MAP,
  AdminDepartmentId,
  AdminTabId,
  getPinnedAdminTabs,
  getToolsByDepartment,
  searchAdminTools,
} from '@/lib/adminNavigation';
const logoImg = '/logo-192.png';

const HelpBubble = ({ text }: { text: string }) => (
  <Popover>
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label="help"
        onClick={(e) => e.stopPropagation()}
        className="flex-shrink-0 p-1 rounded-full text-white/40 hover:text-white hover:bg-white/10 transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
    </PopoverTrigger>
    <PopoverContent side="top" align="center" className="w-64 text-sm leading-relaxed z-[60]">
      {text}
    </PopoverContent>
  </Popover>
);


interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: any) => void;
  isOpen: boolean;
  onToggle: () => void;
  userRole: 'student' | 'instructor' | 'admin' | 'secretary' | 'production';
  'data-onboarding'?: string;
}

export const DashboardSidebar = ({ activeTab, onTabChange, isOpen, onToggle, userRole, ...props }: SidebarProps) => {
  const { t, dir } = useLanguage();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const unreadMessages = useUnreadMessages();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768 && isOpen) {
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen]);

  const studentTabs = [
    { id: 'overview', label: { ar: 'نظرة عامة', en: 'Overview' }, icon: LayoutDashboard, onboardingId: null, showBadge: false, isAction: false },
    { id: 'courses', label: { ar: 'دوراتي', en: 'My Courses' }, icon: BookOpen, onboardingId: null, showBadge: false, isAction: false },
    { id: 'build-bundle', label: { ar: 'أنشئ بكجك 🎁', en: 'Build Your Bundle' }, icon: Package, onboardingId: null, showBadge: false, isAction: false },
    { id: 'assignments', label: { ar: 'واجباتي', en: 'Assignments' }, icon: ClipboardList, onboardingId: null, showBadge: false, isAction: false },
    { id: 'progress', label: { ar: 'تقدمي', en: 'Progress' }, icon: TrendingUp, onboardingId: null, showBadge: false, isAction: false },
    { id: 'certificates', label: { ar: 'شهاداتي', en: 'Certificates' }, icon: Award, onboardingId: null, showBadge: false, isAction: false },
    { id: 'payments', label: { ar: 'مدفوعاتي', en: 'My Payments' }, icon: Wallet, onboardingId: null, showBadge: false, isAction: false },
    { id: 'request', label: { ar: 'طلب دورة مخصص', en: 'Request Course' }, icon: FileText, onboardingId: 'request', showBadge: false, isAction: false },
    { id: 'my-requests', label: { ar: 'طلباتي', en: 'My Requests' }, icon: MessageSquare, onboardingId: null, showBadge: true, isAction: false },
    { id: 'achievements', label: { ar: 'إنجازاتي', en: 'Achievements' }, icon: Trophy, onboardingId: null, showBadge: false, isAction: false },
    { id: 'planner', label: { ar: 'الجدول الدراسي', en: 'Study Planner' }, icon: CalendarDays, onboardingId: null, showBadge: false, isAction: false },
    { id: 'support-chat', label: { ar: 'محادثة الدعم', en: 'Support Chat' }, icon: Headphones, onboardingId: null, showBadge: false, isAction: true },
  ];

  const instructorTabs = [
    { id: 'overview', label: { ar: 'نظرة عامة', en: 'Overview' }, icon: LayoutDashboard, onboardingId: null, showBadge: false, isAction: false },
    { id: 'courses', label: { ar: 'دوراتي', en: 'My Courses' }, icon: BookOpen, onboardingId: null, showBadge: false, isAction: false },
    { id: 'communities', label: { ar: 'مجتمعات دوراتي 💬', en: 'My Communities' }, icon: MessagesSquare, onboardingId: null, showBadge: false, isAction: false },
    { id: 'assignments', label: { ar: 'الواجبات', en: 'Assignments' }, icon: ClipboardList, onboardingId: null, showBadge: false, isAction: false },
    { id: 'question-bank', label: { ar: 'بنك الأسئلة', en: 'Question Bank' }, icon: HelpCircle, onboardingId: null, showBadge: false, isAction: false },
    { id: 'assigned-requests', label: { ar: 'الطلبات المحالة إليّ', en: 'Assigned Requests' }, icon: Inbox, onboardingId: null, showBadge: false, isAction: false },
    { id: 'students', label: { ar: 'طلابي', en: 'My Students' }, icon: Users, onboardingId: null, showBadge: false, isAction: false },
    { id: 'student-engagement', label: { ar: 'تفاعل الطلاب', en: 'Student Engagement' }, icon: Activity, onboardingId: null, showBadge: false, isAction: false },
    { id: 'earnings', label: { ar: 'أرباحي', en: 'Earnings' }, icon: DollarSign, onboardingId: null, showBadge: false, isAction: false },
    { id: 'withdrawals', label: { ar: 'سحب الأرباح', en: 'Withdrawals' }, icon: Wallet, onboardingId: null, showBadge: false, isAction: false },
    { id: 'payouts', label: { ar: 'مستحقاتي', en: 'My Payouts' }, icon: Landmark, onboardingId: null, showBadge: false, isAction: false },
    { id: 'messages', label: { ar: 'الرسائل', en: 'Messages' }, icon: MessageSquare, onboardingId: null, showBadge: false, isAction: false },
    { id: 'analytics', label: { ar: 'التحليلات', en: 'Analytics' }, icon: TrendingUp, onboardingId: null, showBadge: false, isAction: false },
    { id: 'ai-assistant', label: { ar: 'مساعدك الذكي', en: 'AI Assistant' }, icon: Sparkles, onboardingId: null, showBadge: false, isAction: false },
    { id: 'my-card', label: { ar: 'بطاقتي التعريفية', en: 'My Teacher Card' }, icon: IdCard, onboardingId: null, showBadge: false, isAction: false },
  ];

  const adminTabs = [
    { id: 'overview', label: { ar: 'نظرة عامة', en: 'Overview' }, icon: LayoutDashboard, onboardingId: null, showBadge: false, isAction: false },
    { id: 'comprehensive-users', label: { ar: 'دليل المستخدمين الشامل 👥', en: 'Comprehensive Users Hub' }, icon: Users, onboardingId: null, showBadge: false, isAction: false },
    { id: 'users', label: { ar: 'المستخدمين', en: 'Users' }, icon: Users, onboardingId: null, showBadge: false, isAction: false },
    { id: 'user-insights', label: { ar: 'معلومات المستخدمين', en: 'User Insights' }, icon: UserCheck, onboardingId: null, showBadge: false, isAction: false },
    { id: 'instructor-detail', label: { ar: 'المعلم بالتفصيل', en: 'Instructor Detail' }, icon: UserCog, onboardingId: null, showBadge: false, isAction: false },
    { id: 'teachers-onboarding', label: { ar: 'انضمام المعلمين والمصادر', en: 'Teachers Onboarding' }, icon: UserCheck, onboardingId: null, showBadge: false, isAction: false },
    { id: 'student-detail', label: { ar: 'الطالب بالتفصيل', en: 'Student Detail' }, icon: StudentIcon, onboardingId: null, showBadge: false, isAction: false },
    { id: 'courses', label: { ar: 'الدورات', en: 'Courses' }, icon: BookOpen, onboardingId: null, showBadge: false, isAction: false },
    { id: 'course-approvals', label: { ar: 'موافقة على دورات المعلم', en: 'Course Approvals' }, icon: CheckCircle, onboardingId: null, showBadge: false, isAction: false },
    { id: 'bundles', label: { ar: 'إدارة البكجات 📦', en: 'Bundles Management' }, icon: Package, onboardingId: null, showBadge: false, isAction: false },
    { id: 'communities', label: { ar: 'مجتمعات وقروبات الدورات 💬', en: 'Course Communities' }, icon: MessagesSquare, onboardingId: null, showBadge: false, isAction: false },
    { id: 'universities', label: { ar: 'الجهات', en: 'Universities' }, icon: Building2, onboardingId: null, showBadge: false, isAction: false },
    { id: 'colleges', label: { ar: 'الكليات', en: 'Colleges' }, icon: School, onboardingId: null, showBadge: false, isAction: false },
    { id: 'majors', label: { ar: 'التخصصات', en: 'Majors' }, icon: GraduationCap, onboardingId: null, showBadge: false, isAction: false },
    { id: 'students-by-major', label: { ar: 'الطلاب حسب التخصص', en: 'Students by Major' }, icon: Users, onboardingId: null, showBadge: false, isAction: false },
    { id: 'workflow', label: { ar: 'سير العمل', en: 'Workflow' }, icon: Workflow, onboardingId: null, showBadge: false, isAction: false },
    { id: 'video-analytics', label: { ar: 'إحصائيات الفيديو', en: 'Video Analytics' }, icon: Video, onboardingId: null, showBadge: false, isAction: false },
    { id: 'preview-students', label: { ar: 'طلاب المعاينة', en: 'Preview Students' }, icon: Eye, onboardingId: null, showBadge: false, isAction: false },
    { id: 'ai-control', label: { ar: 'التحكم بالذكاء الاصطناعي 🤖', en: 'AI Control Center' }, icon: Bot, onboardingId: null, showBadge: false, isAction: false },
    { id: 'mega-ai-ops', label: { ar: 'الرادار والعمليات العصبية', en: 'Mega AI Operations' }, icon: BrainCircuit, onboardingId: null, showBadge: false, isAction: false },
    { id: 'requests', label: { ar: 'الطلبات', en: 'Requests' }, icon: FileText, onboardingId: null, showBadge: false, isAction: false },
    { id: 'support', label: { ar: 'محادثات الدعم', en: 'Support Chats' }, icon: Headphones, onboardingId: null, showBadge: false, isAction: false },
    { id: 'payments', label: { ar: 'المدفوعات', en: 'Payments' }, icon: DollarSign, onboardingId: null, showBadge: false, isAction: false },
    { id: 'live-payments', label: { ar: 'الإشعارات الفورية للمدفوعات', en: 'Live Payment Alerts' }, icon: Activity, onboardingId: null, showBadge: false, isAction: false },
    { id: 'abandoned-payments', label: { ar: 'الدفع المهجور', en: 'Abandoned Payments' }, icon: ShieldAlert, onboardingId: null, showBadge: false, isAction: false },
    { id: 'payment-methods', label: { ar: 'طرق الدفع للدورات', en: 'Payment Methods' }, icon: CreditCard, onboardingId: null, showBadge: false, isAction: false },
    { id: 'monthly-installments', label: { ar: 'تقسيط على الأشهر', en: 'Monthly Installments' }, icon: CalendarClock, onboardingId: null, showBadge: false, isAction: false },
    { id: 'financial-dashboard', label: { ar: 'لوحة المصاريف', en: 'Financial Dashboard' }, icon: Wallet, onboardingId: null, showBadge: false, isAction: false },
    { id: 'accounting', label: { ar: 'دفتر الحسابات', en: 'Accounting Ledger' }, icon: FileText, onboardingId: null, showBadge: false, isAction: false },
    { id: 'payout-negotiations', label: { ar: 'طرق الدفع والتفاوض', en: 'Payout Negotiations' }, icon: Landmark, onboardingId: null, showBadge: false, isAction: false },
    { id: 'withdrawals', label: { ar: 'طلبات السحب', en: 'Withdrawals' }, icon: Send, onboardingId: null, showBadge: false, isAction: false },
    { id: 'coupons', label: { ar: 'الكوبونات', en: 'Coupons' }, icon: Ticket, onboardingId: null, showBadge: false, isAction: false },
    { id: 'reports', label: { ar: 'التقارير', en: 'Reports' }, icon: TrendingUp, onboardingId: null, showBadge: false, isAction: false },
    { id: 'notifications', label: { ar: 'الإشعارات', en: 'Notifications' }, icon: MessageSquare, onboardingId: null, showBadge: false, isAction: false },
    { id: 'logs', label: { ar: 'السجلات', en: 'System Logs' }, icon: FileText, onboardingId: null, showBadge: false, isAction: false },
    { id: 'capture-attempts', label: { ar: 'محاولات التقاط الشاشة', en: 'Screen Capture Attempts' }, icon: ShieldAlert, onboardingId: null, showBadge: false, isAction: false },
    { id: 'instructor-specialties', label: { ar: 'تخصصات المعلمين', en: 'Instructor Specialties' }, icon: UserCog, onboardingId: null, showBadge: false, isAction: false },
    { id: 'instructor-settings', label: { ar: 'إعدادات المعلمين', en: 'Instructor Settings' }, icon: Percent, onboardingId: null, showBadge: false, isAction: false },
    { id: 'instructor-payouts', label: { ar: 'دفع أجور المعلمين', en: 'Instructor Payouts' }, icon: Wallet, onboardingId: null, showBadge: false, isAction: false },
    { id: 'student-refunds', label: { ar: 'مستحقات الطلبة المنسحبين', en: 'Withdrawn Students Refunds' }, icon: RotateCcw, onboardingId: null, showBadge: false, isAction: false },
    { id: 'terms', label: { ar: 'الشروط والسياسات', en: 'Terms & Policies' }, icon: FileText, onboardingId: null, showBadge: false, isAction: false },
    { id: 'nelc', label: { ar: 'التكامل مع المركز الوطني', en: 'NELC Integration' }, icon: ShieldAlert, onboardingId: null, showBadge: false, isAction: false },
    { id: 'general', label: { ar: 'الإعدادات العامة', en: 'General Settings' }, icon: Settings, onboardingId: null, showBadge: false, isAction: false },
  ];

  const getTabs = () => {
    switch (userRole) {
      case 'instructor':
        return instructorTabs;
      case 'admin':
        return adminTabs;
      default:
        return studentTabs;
    }
  };

  const tabs = getTabs();
  const language = dir === 'rtl' ? 'ar' : 'en';

  const groupDefs = getGroups(userRole);
  const overviewTab = tabs.find((t) => t.id === 'overview');
  const comprehensiveTab = tabs.find((t) => t.id === 'comprehensive-users');
  const visibleGroups = groupDefs
    .map((g) => ({ ...g, tabs: g.items.map((id) => tabs.find((t) => t.id === id)).filter(Boolean) as any[] }))
    .filter((g) => g.tabs.length > 0);
  const groupedIds = new Set(visibleGroups.flatMap((g) => g.tabs.map((t: any) => t.id)));
  const ungroupedTabs = tabs.filter((t) => t.id !== 'overview' && t.id !== 'comprehensive-users' && !groupedIds.has(t.id));

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [openAdminDept, setOpenAdminDept] = useState<AdminDepartmentId | null>(null);
  const [pinnedAdminTabs, setPinnedAdminTabs] = useState<AdminTabId[]>(() => getPinnedAdminTabs());
  const [favoritesExpanded, setFavoritesExpanded] = useState(true);

  useEffect(() => {
    const syncPinned = () => setPinnedAdminTabs(getPinnedAdminTabs());
    window.addEventListener('admin-pinned-changed', syncPinned);
    return () => window.removeEventListener('admin-pinned-changed', syncPinned);
  }, []);

  useEffect(() => {
    const active = visibleGroups.find((g) => g.tabs.some((t: any) => t.id === activeTab));
    if (active) {
      setOpenGroups((prev) => (prev[active.id] ? prev : { ...prev, [active.id]: true }));
    }
    if (userRole === 'admin') {
      const currentTool = ADMIN_TOOL_MAP[activeTab as AdminTabId];
      if (currentTool && currentTool.department !== 'home') {
        setOpenAdminDept(currentTool.department);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, userRole]);

  const adminSearchResults = useMemo(() => {
    if (userRole !== 'admin' || !sidebarSearch.trim()) return [];
    return searchAdminTools(sidebarSearch);
  }, [userRole, sidebarSearch]);

  const toggleGroup = (id: string) =>
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleLogout = async () => {
    await signOut();
    toast.success(language === 'ar' ? 'تم تسجيل الخروج بنجاح' : 'Logged out successfully');
    navigate('/');
  };

  const handleTabClick = (tab: any) => {
    if (tab.isAction && tab.id === 'support-chat') {
      openChatWidget();
    } else {
      onTabChange(tab.id);
    }
    if (window.innerWidth < 768) {
      onToggle();
    }
  };

  const renderTab = (tab: any) => (
    <div key={tab.id} className="flex items-center gap-1">
      <button
        onClick={() => handleTabClick(tab)}
        data-onboarding={tab.onboardingId || undefined}
        className={cn(
          'flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 relative group',
          tab.isAction
            ? 'text-sky/90 hover:bg-sky/10 border border-sky/20 hover:border-sky/40'
            : activeTab === tab.id
              ? 'bg-gradient-to-r from-primary/90 to-primary/70 text-white shadow-lg shadow-primary/20'
              : 'text-white/70 hover:bg-white/8 hover:text-white'
        )}
      >
        <tab.icon
          className={cn(
            'w-5 h-5 flex-shrink-0 transition-transform duration-200',
            activeTab !== tab.id && !tab.isAction && 'group-hover:scale-110'
          )}
        />
        {isOpen && <span className="text-sm font-medium truncate">{tab.label[language]}</span>}
        {tab.showBadge && unreadMessages > 0 && (
          <Badge
            className={cn(
              'h-5 min-w-5 px-1 flex items-center justify-center text-xs bg-accent text-accent-foreground',
              isOpen ? 'ms-auto' : 'absolute -top-1 -end-1'
            )}
          >
            {unreadMessages}
          </Badge>
        )}
      </button>
      {isOpen && ITEM_HELP[tab.id] && <HelpBubble text={ITEM_HELP[tab.id][language]} />}
    </div>
  );


  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 md:hidden transition-opacity duration-300"
          onClick={onToggle}
        />
      )}

      {/* Mobile Toggle Button */}
      <Button
        variant="outline"
        size="icon"
        onClick={onToggle}
        className={cn(
          "fixed top-4 z-50 md:hidden shadow-lg rounded-xl",
          dir === 'rtl' ? 'right-4' : 'left-4',
          isOpen && 'hidden'
        )}
      >
        <Menu className="w-5 h-5" />
      </Button>

      <aside
        className={cn(
          'fixed top-0 h-screen border-e border-sidebar-border transition-all duration-300 z-40',
          'md:translate-x-0',
          isOpen ? 'w-64' : 'md:w-20',
          dir === 'rtl' 
            ? cn('right-0', !isOpen && 'translate-x-full md:translate-x-0')
            : cn('left-0', !isOpen && '-translate-x-full md:translate-x-0')
        )}
        style={{
          background: 'linear-gradient(180deg, hsl(215, 55%, 12%) 0%, hsl(215, 50%, 16%) 40%, hsl(200, 45%, 14%) 70%, hsl(155, 40%, 14%) 100%)',
        }}
      >
        {/* Decorative glow */}
        <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-b from-primary/10 to-transparent pointer-events-none" />
        <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-secondary/8 to-transparent pointer-events-none" />

        {/* Logo & Close */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/10 relative">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden bg-gradient-gold shadow-gold">
              <img src={logoImg} alt="Logo" className="w-8 h-8 object-contain" />
            </div>
            {isOpen && (
              <span className="text-xl font-bold text-white">جسوركم</span>
            )}
          </Link>
          
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="text-white/80 hover:bg-white/10 md:hidden rounded-xl"
          >
            <X className="w-5 h-5" />
          </Button>
          
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            className="text-white/80 hover:bg-white/10 hidden md:flex rounded-xl"
          >
            {dir === 'rtl' ? (
              isOpen ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />
            ) : (
              isOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />
            )}
          </Button>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1.5 pb-32 overflow-y-auto max-h-[calc(100vh-10rem)] sidebar-scrollbar relative">
          {userRole === 'admin' ? (
            isOpen ? (
              <>
                {/* Instant Sidebar Search for Admin */}
                <div className="relative mb-2">
                  <Search className="w-4 h-4 text-white/45 absolute top-2.5 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder={language === 'ar' ? 'ابحث في القائمة...' : 'Filter menu...'}
                    className="w-full h-9 rounded-xl bg-white/10 border border-white/15 focus:border-primary/60 focus:bg-white/15 text-xs text-white placeholder:text-white/45 ps-9 pe-8 outline-none transition-colors"
                  />
                  {sidebarSearch && (
                    <button
                      type="button"
                      onClick={() => setSidebarSearch('')}
                      className="absolute top-2 end-2 p-0.5 rounded-md text-white/60 hover:text-white hover:bg-white/10"
                      aria-label="clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {sidebarSearch.trim() ? (
                  adminSearchResults.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-white/50">
                      {language === 'ar' ? 'لا توجد نتائج مطابقة' : 'No matching items'}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="px-2 text-[11px] text-white/50 font-medium">
                        {language === 'ar'
                          ? `النتائج (${adminSearchResults.length})`
                          : `Results (${adminSearchResults.length})`}
                      </p>
                      {adminSearchResults.map((tool) => {
                        const Icon = tool.icon;
                        const isActive = activeTab === tool.id;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              onTabChange(tool.id);
                              setSidebarSearch('');
                              if (window.innerWidth < 768) onToggle();
                            }}
                            className={cn(
                              'w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-start transition-all',
                              isActive
                                ? 'bg-gradient-to-r from-primary/90 to-primary/70 text-white shadow-md'
                                : 'text-white/80 hover:bg-white/10 hover:text-white'
                            )}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="text-xs font-medium truncate">{tool.label[language]}</span>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <>
                    {/* Home / Overview Button */}
                    <button
                      type="button"
                      onClick={() => {
                        onTabChange('overview');
                        if (window.innerWidth < 768) onToggle();
                      }}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200',
                        activeTab === 'overview'
                          ? 'bg-gradient-to-r from-primary/90 to-primary/70 text-white shadow-lg shadow-primary/20 font-bold'
                          : 'text-white/85 hover:bg-white/10 hover:text-white font-medium'
                      )}
                    >
                      <LayoutDashboard className="w-5 h-5 shrink-0" />
                      <span className="text-sm truncate">{language === 'ar' ? 'الرئيسية' : 'Overview'}</span>
                    </button>

                    {/* Pinned Quick Favorites */}
                    {pinnedAdminTabs.length > 0 && (
                      <div className="pt-1.5 pb-1 border-b border-white/10">
                        <button
                          type="button"
                          onClick={() => setFavoritesExpanded((v) => !v)}
                          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-amber-300/90 hover:text-amber-200 transition-colors"
                        >
                          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {language === 'ar' ? 'الوصول السريع' : 'Quick Access'}
                          </span>
                          <ChevronDown
                            className={cn(
                              'w-3.5 h-3.5 transition-transform',
                              favoritesExpanded ? 'rotate-0' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'
                            )}
                          />
                        </button>
                        {favoritesExpanded && (
                          <div className="space-y-0.5 mt-1">
                            {pinnedAdminTabs.slice(0, 6).map((id) => {
                              const tool = ADMIN_TOOL_MAP[id];
                              if (!tool) return null;
                              const Icon = tool.icon;
                              const isActive = activeTab === id;
                              return (
                                <button
                                  key={`pin-${id}`}
                                  type="button"
                                  onClick={() => {
                                    onTabChange(id);
                                    if (window.innerWidth < 768) onToggle();
                                  }}
                                  className={cn(
                                    'w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-start transition-all',
                                    isActive
                                      ? 'bg-primary text-white font-semibold shadow-sm'
                                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                                  )}
                                >
                                  <Icon className="w-4 h-4 shrink-0 opacity-90" />
                                  <span className="text-xs font-medium truncate">{tool.label[language]}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 6 Clean Accordion Departments */}
                    <div className="pt-1 space-y-1">
                      <p className="px-3 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-white/40">
                        {language === 'ar' ? 'الأقسام الرئيسية (6)' : 'Main Departments (6)'}
                      </p>
                      {ADMIN_DEPARTMENTS.map((dept) => {
                        const deptTools = getToolsByDepartment(dept.id).filter((t) => t.id !== 'settings');
                        const DeptIcon = dept.icon;
                        const expanded = openAdminDept === dept.id;
                        const hasActive = deptTools.some((t) => t.id === activeTab);
                        return (
                          <div key={dept.id} className="rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setOpenAdminDept(expanded ? null : dept.id)}
                              className={cn(
                                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-all text-start',
                                hasActive
                                  ? 'bg-white/12 text-white font-bold'
                                  : expanded
                                    ? 'bg-white/8 text-white font-semibold'
                                    : 'text-white/75 hover:bg-white/8 hover:text-white font-medium'
                              )}
                            >
                              <DeptIcon className="w-4 h-4 shrink-0 text-amber-300/90" />
                              <span className="text-xs flex-1 truncate">{dept.label[language]}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/10 text-white/70 font-semibold">
                                {deptTools.length}
                              </span>
                              <ChevronDown
                                className={cn(
                                  'w-3.5 h-3.5 shrink-0 text-white/50 transition-transform duration-200',
                                  expanded ? 'rotate-0' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'
                                )}
                              />
                            </button>

                            {expanded && (
                              <div className="mt-1 mb-1.5 space-y-0.5 ps-3 border-s border-white/10 ms-4">
                                {deptTools.map((tool) => {
                                  const ToolIcon = tool.icon;
                                  const isActive = activeTab === tool.id;
                                  return (
                                    <div key={tool.id} className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onTabChange(tool.id);
                                          if (window.innerWidth < 768) onToggle();
                                        }}
                                        className={cn(
                                          'flex-1 min-w-0 flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-start transition-all',
                                          isActive
                                            ? 'bg-gradient-to-r from-primary/90 to-primary/70 text-white shadow-md font-semibold'
                                            : 'text-white/70 hover:bg-white/8 hover:text-white'
                                        )}
                                      >
                                        <ToolIcon className="w-4 h-4 shrink-0" />
                                        <span className="text-xs truncate">{tool.label[language]}</span>
                                      </button>
                                      <HelpBubble text={tool.description[language]} />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            ) : (
              /* Collapsed Admin Sidebar: Clean 7 icons (Overview + 6 Departments) instead of 44 */
              <div className="space-y-1.5 flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => onTabChange('overview')}
                  title={language === 'ar' ? 'الرئيسية' : 'Overview'}
                  className={cn(
                    'w-12 h-11 rounded-xl flex items-center justify-center transition-all',
                    activeTab === 'overview'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <LayoutDashboard className="w-5 h-5" />
                </button>
                <div className="w-8 h-px bg-white/15 my-1" />
                {ADMIN_DEPARTMENTS.map((dept) => {
                  const DeptIcon = dept.icon;
                  const deptTools = getToolsByDepartment(dept.id);
                  const hasActive = deptTools.some((t) => t.id === activeTab);
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => {
                        setOpenAdminDept(dept.id);
                        onToggle();
                      }}
                      title={dept.label[language]}
                      className={cn(
                        'w-12 h-11 rounded-xl flex items-center justify-center transition-all',
                        hasActive
                          ? 'bg-primary/90 text-white shadow-md'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      <DeptIcon className="w-5 h-5" />
                    </button>
                  );
                })}
              </div>
            )
          ) : isOpen ? (
            <>
              {overviewTab && renderTab(overviewTab)}
              {comprehensiveTab && renderTab(comprehensiveTab)}
              {visibleGroups.map((group) => {
                const expanded = !!openGroups[group.id];
                const hasActive = group.tabs.some((t: any) => t.id === activeTab);
                return (
                  <div key={group.id} className="pt-1">
                    <div
                      className={cn(
                        'w-full flex items-center gap-2 px-3 py-2 rounded-xl transition-colors',
                        hasActive ? 'text-white' : 'text-white/60 hover:text-white/90'
                      )}
                    >
                      <button
                        onClick={() => toggleGroup(group.id)}
                        className="flex-1 flex items-center gap-2 text-start"
                      >
                        <ChevronDown
                          className={cn(
                            'w-4 h-4 flex-shrink-0 transition-transform duration-200',
                            expanded ? 'rotate-0' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'
                          )}
                        />
                        <span className="text-xs font-semibold uppercase tracking-wide truncate">
                          {group.label[language]}
                        </span>
                      </button>
                      <HelpBubble text={group.help[language]} />
                    </div>

                    {expanded && (
                      <div className="space-y-1 ps-2">
                        {group.tabs.map((tab: any) => renderTab(tab))}
                      </div>
                    )}
                  </div>
                );
              })}
              {ungroupedTabs.map((tab) => renderTab(tab))}
            </>
          ) : (
            tabs.map((tab) => renderTab(tab))
          )}
        </nav>


        {/* Bottom Actions */}
        <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-white/10 space-y-1" style={{ background: 'linear-gradient(0deg, hsl(215, 55%, 10%) 0%, hsl(215, 55%, 12%) 100%)' }}>
          {userRole === 'admin' && (
            <button
              onClick={() => {
                onTabChange('settings');
                if (window.innerWidth < 768) onToggle();
              }}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200',
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-primary/90 to-primary/70 text-white shadow-lg shadow-primary/20'
                  : 'text-white/70 hover:bg-white/8 hover:text-white'
              )}
            >
              <Settings className="w-5 h-5 flex-shrink-0" />
              {isOpen && <span className="text-sm">{language === 'ar' ? 'الإعدادات' : 'Settings'}</span>}
            </button>
          )}

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-red-400 hover:bg-red-500/10 transition-all duration-200"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            {isOpen && <span className="text-sm">{language === 'ar' ? 'تسجيل الخروج' : 'Logout'}</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
