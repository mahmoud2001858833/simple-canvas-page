import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AdminStats } from '@/components/dashboard/admin/AdminStats';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CreditCard,
  FileText,
  HelpCircle,
  Landmark,
  LayoutGrid,
  MessageSquare,
  Search,
  ShieldAlert,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import {
  ADMIN_DEPARTMENTS,
  ADMIN_DEPARTMENT_MAP,
  ADMIN_TOOL_MAP,
  ADMIN_TOOLS,
  AdminDepartmentId,
  AdminTabId,
  getPinnedAdminTabs,
  getToolsByDepartment,
  searchAdminTools,
  togglePinnedAdminTab,
} from '@/lib/adminNavigation';
import { toast } from 'sonner';

interface AdminHubProps {
  onNavigate: (tab: string) => void;
}

export const AdminHub = ({ onNavigate }: AdminHubProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';
  const Arrow = isRTL ? ArrowLeft : ArrowRight;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState<AdminDepartmentId | 'all' | null>(null);
  const [pinnedTabs, setPinnedTabs] = useState<AdminTabId[]>(() => getPinnedAdminTabs());
  const explorerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setPinnedTabs(getPinnedAdminTabs());
    window.addEventListener('admin-pinned-changed', sync);
    return () => window.removeEventListener('admin-pinned-changed', sync);
  }, []);

  // Fetch real-time attention alerts across all platform vectors
  const { data: alerts } = useQuery({
    queryKey: ['admin-hub-alerts-v2'],
    queryFn: async () => {
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [approvals, requests, withdrawals, support, abandoned, captures, pendingNegotiations] = await Promise.all([
        supabase.from('courses').select('id', { count: 'exact', head: true }).eq('approval_status', 'pending'),
        supabase.from('custom_course_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('withdrawal_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('support_chats').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending').lt('created_at', dayAgo),
        supabase.from('screen_capture_attempts').select('id', { count: 'exact', head: true }).gte('created_at', dayAgo),
        (supabase as any).from('teacher_payout_settings').select('id', { count: 'exact', head: true }).in('status', ['pending_review', 'in_negotiation', 'offer_sent']),
      ]);

      return {
        approvals: approvals.count || 0,
        requests: requests.count || 0,
        withdrawals: withdrawals.count || 0,
        support: support.count || 0,
        abandoned: abandoned.count || 0,
        captures: captures.count || 0,
        pendingNegotiations: pendingNegotiations.count || 0,
      };
    },
    staleTime: 30000,
  });

  // Emergency platform risk status
  const { data: activeRisk } = useQuery({
    queryKey: ['admin-platform-risk-hub'],
    queryFn: async () => {
      const { data } = await supabase
        .from('platform_settings')
        .select('setting_value')
        .eq('setting_key', 'active_platform_risk')
        .maybeSingle();

      if (!data?.setting_value) return null;
      try {
        const parsed = typeof data.setting_value === 'string' ? JSON.parse(data.setting_value) : data.setting_value;
        return parsed?.active ? parsed : null;
      } catch {
        return null;
      }
    },
    refetchInterval: 15000,
  });

  const getToolAlertCount = (alertKey?: string): number => {
    if (!alertKey || !alerts) return 0;
    return (alerts as Record<string, number>)[alertKey] || 0;
  };

  const getDepartmentAlertCount = (deptId: AdminDepartmentId): number => {
    return getToolsByDepartment(deptId).reduce((sum, t) => sum + getToolAlertCount(t.alertKey), 0);
  };

  const alertCards = [
    {
      id: 'course-approvals',
      icon: BookOpenCheck,
      count: alerts?.approvals || 0,
      label: isRTL ? 'دورات بانتظار الاعتماد' : 'Courses awaiting approval',
      tone: 'border-amber-400/50 bg-amber-500/10 text-amber-900 dark:text-amber-200',
    },
    {
      id: 'payout-negotiations',
      icon: Landmark,
      count: alerts?.pendingNegotiations || 0,
      label: isRTL ? 'مفاوضات أرباح معلمين نشطة' : 'Active payout negotiations',
      tone: 'border-purple-400/50 bg-purple-500/10 text-purple-900 dark:text-purple-200',
    },
    {
      id: 'requests',
      icon: FileText,
      count: alerts?.requests || 0,
      label: isRTL ? 'طلبات دورات مخصصة معلقة' : 'Pending custom requests',
      tone: 'border-blue-400/50 bg-blue-500/10 text-blue-900 dark:text-blue-200',
    },
    {
      id: 'withdrawals',
      icon: Wallet,
      count: alerts?.withdrawals || 0,
      label: isRTL ? 'طلبات سحب أرباح معلقة' : 'Pending withdrawals',
      tone: 'border-emerald-400/50 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
    },
    {
      id: 'support',
      icon: MessageSquare,
      count: alerts?.support || 0,
      label: isRTL ? 'محادثات دعم فني مفتوحة' : 'Open support chats',
      tone: 'border-teal-400/50 bg-teal-500/10 text-teal-900 dark:text-teal-200',
    },
    {
      id: 'abandoned-payments',
      icon: CreditCard,
      count: alerts?.abandoned || 0,
      label: isRTL ? 'مدفوعات مهجورة (+24 ساعة)' : 'Abandoned payments (24h+)',
      tone: 'border-rose-400/50 bg-rose-500/10 text-rose-900 dark:text-rose-200',
    },
    {
      id: 'capture-attempts',
      icon: ShieldAlert,
      count: alerts?.captures || 0,
      label: isRTL ? 'محاولات تصوير شاشة مرصودة' : 'Screen capture attempts (24h)',
      tone: 'border-red-400/50 bg-red-500/10 text-red-900 dark:text-red-200',
    },
  ];

  const activeAlerts = alertCards.filter((a) => a.count > 0);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchAdminTools(searchQuery);
  }, [searchQuery]);

  const pinnedTools = useMemo(
    () => pinnedTabs.map((id) => ADMIN_TOOL_MAP[id]).filter(Boolean),
    [pinnedTabs]
  );

  const explorerTools = useMemo(() => {
    if (selectedDepartment === 'all') {
      return ADMIN_TOOLS.filter((t) => t.id !== 'overview');
    }
    if (selectedDepartment) {
      return getToolsByDepartment(selectedDepartment);
    }
    return [];
  }, [selectedDepartment]);

  const openDepartment = (dept: AdminDepartmentId | 'all') => {
    setSelectedDepartment(dept);
    setTimeout(() => {
      explorerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleTogglePin = (e: React.MouseEvent, tabId: AdminTabId) => {
    e.stopPropagation();
    const next = togglePinnedAdminTab(tabId);
    setPinnedTabs(next);
    const tool = ADMIN_TOOL_MAP[tabId];
    if (tool) {
      toast.success(
        next.includes(tabId)
          ? isRTL
            ? `تم تثبيت «${tool.label.ar}» في الوصول السريع`
            : `Pinned "${tool.label.en}"`
          : isRTL
            ? `تمت إزالة «${tool.label.ar}» من الوصول السريع`
            : `Unpinned "${tool.label.en}"`
      );
    }
  };

  return (
    <div className="space-y-7" dir={dir}>
      {/* Instant Search Strip at Top */}
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-l from-primary/5 via-card to-card p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
              {isRTL ? 'مركز إدارة منصة جسوركم' : 'Josoorcom Admin Command Center'}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {isRTL
                ? 'تم تنظيم جميع الأدوات في 6 أقسام واضحة — أو اكتب اسم أي أداة للوصول إليها فوراً.'
                : 'All 43 admin tools organized cleanly into 6 departments — or search to jump instantly.'}
            </p>
          </div>

          <div className="relative w-full md:w-96 shrink-0">
            <Search className="w-4 h-4 absolute top-3.5 start-3.5 text-primary" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isRTL
                  ? 'ابحث عن أي أداة (مثال: كوبون، آيبان، دورات، دعم...)'
                  : 'Search any tool (e.g., coupons, IBAN, courses...)'
              }
              className="ps-10 pe-9 h-11 rounded-xl bg-background border-primary/25 focus-visible:ring-primary text-sm shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-3 end-3 p-0.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                aria-label="clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Immediate Live Search Results right under the search bar */}
        {searchQuery.trim() && (
          <div className="mt-4 pt-4 border-t border-border/60">
            {searchResults.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <HelpCircle className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-semibold">
                  {isRTL ? 'لا توجد أداة مطابقة لبحثك' : 'No matching tools found'}
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchResults.map((tool) => {
                  const Icon = tool.icon;
                  const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
                  const count = getToolAlertCount(tool.alertKey);
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onNavigate(tool.id)}
                      className="flex items-start gap-3 p-3.5 rounded-xl border border-border bg-card hover:border-primary/50 hover:shadow-md transition-all text-start group"
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          dept ? `${dept.accentBg} ${dept.accentText}` : 'bg-primary/10 text-primary'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-foreground group-hover:text-primary truncate">
                            {tool.label[language]}
                          </span>
                          {count > 0 && (
                            <Badge variant="destructive" className="text-[10px] h-5 px-1.5 shrink-0">
                              {count}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                          {tool.description[language]}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Serene View (Hidden only while typing a search) */}
      {!searchQuery.trim() && (
        <>
          {/* 1. Live KPI Statistics */}
          <AdminStats />

          {/* Emergency Platform Risk Banner if active */}
          {activeRisk && (
            <Card className="border-2 border-destructive bg-destructive/10 shadow-lg">
              <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-destructive text-white animate-pulse">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-destructive">
                      {isRTL ? 'حالة طوارئ معلنة على مستوى المنصة' : 'Platform Emergency Alert Active'}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {activeRisk.description || activeRisk.title || (isRTL ? 'يرجى مراجعة الرادار الذكي فوراً.' : 'Action required.')}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => onNavigate('mega-ai-ops')}
                  className="gap-2 shadow-sm shrink-0"
                >
                  <span>{isRTL ? 'فتح غرفة العمليات' : 'Open Ops Room'}</span>
                  <Arrow className="w-4 h-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          {/* 2. Needs Attention Now */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-extrabold text-foreground">
                {isRTL ? 'يحتاج انتباهك الآن' : 'Needs Your Attention Now'}
              </h2>
              {activeAlerts.length > 0 && (
                <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 font-bold">
                  {activeAlerts.length}
                </Badge>
              )}
            </div>

            {activeAlerts.length === 0 ? (
              <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>
                  {isRTL
                    ? 'كل شيء مستقر — لا توجد طلبات أو تنبيهات عاجلة بانتظار المراجعة الآن.'
                    : 'Everything looks healthy — no urgent pending actions right now.'}
                </span>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {activeAlerts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigate(a.id)}
                    className={`text-start rounded-xl border p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${a.tone}`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <a.icon className="w-5 h-5" />
                      <span className="text-2xl font-extrabold">{a.count}</span>
                    </div>
                    <div className="text-xs font-bold leading-snug">{a.label}</div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 3. Pinned Daily Quick Access */}
          {pinnedTools.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <h2 className="text-base font-extrabold text-foreground">
                    {isRTL ? 'الوصول السريع اليومي (المفضلة)' : 'Daily Quick Access'}
                  </h2>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {isRTL ? 'يمكنك تثبيت أو إزالة أي أداة بالضغط على النجمة ⭐' : 'Click ⭐ on any tool to customize'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {pinnedTools.slice(0, 6).map((tool) => {
                  const Icon = tool.icon;
                  const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
                  const alertCount = getToolAlertCount(tool.alertKey);
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onNavigate(tool.id)}
                      className="relative flex flex-col items-start gap-2.5 p-3.5 rounded-xl border border-border/80 bg-card hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5 transition-all text-start group"
                    >
                      <div className="w-full flex items-center justify-between">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                            dept ? `${dept.accentBg} ${dept.accentText}` : 'bg-primary/10 text-primary'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        {alertCount > 0 && (
                          <Badge variant="destructive" className="text-[10px] px-1.5 h-5 font-bold">
                            {alertCount}
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs font-bold text-foreground group-hover:text-primary leading-snug line-clamp-2">
                        {tool.label[language]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. The 6 Clean Main Department Workspaces */}
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-foreground">
                  {isRTL ? 'الأقسام الرئيسية للإدارة (6 أقسام)' : 'Main Admin Departments (6)'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isRTL
                    ? 'اختر القسم المطلوب لتظهر لك أدواته فقط بشكل مرتب وواضح دون تشتيت'
                    : 'Pick a department to view only its tools cleanly without clutter'}
                </p>
              </div>

              <Button
                variant={selectedDepartment === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() =>
                  selectedDepartment === 'all' ? setSelectedDepartment(null) : openDepartment('all')
                }
                className="rounded-xl gap-1.5 text-xs font-semibold self-start sm:self-auto"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {selectedDepartment === 'all'
                  ? isRTL
                    ? 'إخفاء الدليل الكامل'
                    : 'Hide Full Directory'
                  : isRTL
                    ? `عرض كل الأدوات (${ADMIN_TOOLS.length - 1})`
                    : `View All Tools (${ADMIN_TOOLS.length - 1})`}
              </Button>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ADMIN_DEPARTMENTS.map((dept) => {
                const DeptIcon = dept.icon;
                const deptTools = getToolsByDepartment(dept.id);
                const deptAlerts = getDepartmentAlertCount(dept.id);
                const isSelected = selectedDepartment === dept.id;

                return (
                  <Card
                    key={dept.id}
                    className={`rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col justify-between ${
                      isSelected
                        ? `ring-2 ring-primary border-primary shadow-md`
                        : 'border-border/80 hover:border-primary/40 hover:shadow-md'
                    }`}
                  >
                    <CardContent className="p-5 space-y-4 flex-1 flex flex-col">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${dept.accentBg} ${dept.accentText}`}
                          >
                            <DeptIcon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-extrabold text-foreground truncate">
                              {dept.label[language]}
                            </h3>
                            <span className="text-xs text-muted-foreground font-medium">
                              {isRTL ? `${deptTools.length} أدوات منظمة` : `${deptTools.length} tools`}
                            </span>
                          </div>
                        </div>

                        {deptAlerts > 0 && (
                          <Badge variant="destructive" className="text-[11px] font-bold shrink-0">
                            {isRTL ? `${deptAlerts} تنبيه` : `${deptAlerts} alerts`}
                          </Badge>
                        )}
                      </div>

                      {/* Plain Description */}
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {dept.description[language]}
                      </p>

                      {/* Top 3 Quick Direct Links inside the department */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {dept.quickIds.map((qid) => {
                          const qTool = ADMIN_TOOL_MAP[qid];
                          if (!qTool) return null;
                          return (
                            <button
                              key={qid}
                              type="button"
                              onClick={() => onNavigate(qid)}
                              className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-muted/70 hover:bg-primary hover:text-primary-foreground text-foreground/85 transition-colors"
                            >
                              {qTool.label[language]}
                            </button>
                          );
                        })}
                      </div>

                      {/* Expand Department Tools Button */}
                      <div className="pt-2 mt-auto">
                        <Button
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          onClick={() =>
                            isSelected ? setSelectedDepartment(null) : openDepartment(dept.id)
                          }
                          className="w-full rounded-xl justify-between text-xs font-bold h-9"
                        >
                          <span>
                            {isSelected
                              ? isRTL
                                ? 'القسم مفتوح بالأسفل'
                                : 'Opened below'
                              : isRTL
                                ? `فتح كل أدوات ${dept.shortLabel.ar} (${deptTools.length})`
                                : `Open all ${dept.shortLabel.en} (${deptTools.length})`}
                          </span>
                          <Arrow className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* 5. Focused Department Tools Drawer (only shows when user clicks a department or "View All") */}
          {selectedDepartment && (
            <section
              ref={explorerRef}
              className="rounded-2xl border-2 border-primary/25 bg-card p-5 space-y-4 shadow-sm scroll-mt-24"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/60">
                <div className="flex items-center gap-2.5">
                  {selectedDepartment !== 'all' && (() => {
                    const dept = ADMIN_DEPARTMENT_MAP[selectedDepartment];
                    const DeptIcon = dept.icon;
                    return (
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${dept.accentBg} ${dept.accentText}`}>
                        <DeptIcon className="w-5 h-5" />
                      </div>
                    );
                  })()}
                  <div>
                    <h3 className="text-base font-extrabold text-foreground">
                      {selectedDepartment === 'all'
                        ? isRTL
                          ? `جميع أدوات لوحة الإدارة (${explorerTools.length} أداة)`
                          : `All Admin Tools (${explorerTools.length})`
                        : ADMIN_DEPARTMENT_MAP[selectedDepartment].label[language]}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {selectedDepartment === 'all'
                        ? isRTL
                          ? 'اضغط على أي أداة لفتحها مباشرة، أو اضغط ⭐ لتثبيتها في الوصول السريع.'
                          : 'Click any tool to open it, or click ⭐ to pin it to quick access.'
                        : ADMIN_DEPARTMENT_MAP[selectedDepartment].description[language]}
                    </p>
                  </div>
                </div>

                {/* Quick Department Switch Pills + Close */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ADMIN_DEPARTMENTS.map((dept) => (
                    <Button
                      key={dept.id}
                      variant={selectedDepartment === dept.id ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => setSelectedDepartment(dept.id)}
                      className="rounded-lg h-7 px-2.5 text-[11px] font-semibold"
                    >
                      {dept.shortLabel[language]}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setSelectedDepartment(null)}
                    className="h-7 w-7 rounded-lg"
                    title={isRTL ? 'إغلاق' : 'Close'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {explorerTools.map((tool) => {
                  const Icon = tool.icon;
                  const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
                  const count = getToolAlertCount(tool.alertKey);
                  const isPinned = pinnedTabs.includes(tool.id);

                  return (
                    <div
                      key={tool.id}
                      onClick={() => onNavigate(tool.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onNavigate(tool.id);
                        }
                      }}
                      className="group cursor-pointer rounded-xl border border-border/80 bg-background/60 hover:bg-card p-4 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/40 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            dept ? `${dept.accentBg} ${dept.accentText}` : 'bg-primary/10 text-primary'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          {count > 0 && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 h-5 font-bold">
                              {count}
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleTogglePin(e, tool.id)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isPinned
                                ? 'text-amber-500 bg-amber-500/10'
                                : 'text-muted-foreground/50 hover:text-amber-500 hover:bg-muted'
                            }`}
                            title={isPinned ? (isRTL ? 'إزالة من المفضلة' : 'Unpin') : isRTL ? 'تثبيت في المفضلة' : 'Pin'}
                          >
                            <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-500' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <h4 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                            {tool.label[language]}
                          </h4>
                          <Arrow className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 mt-1">
                          {tool.description[language]}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
