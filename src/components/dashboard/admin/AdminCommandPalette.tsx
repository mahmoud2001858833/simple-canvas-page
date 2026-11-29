import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Clock, Star, ArrowLeft, ArrowRight, CornerDownLeft, Home } from 'lucide-react';
import {
  ADMIN_DEPARTMENTS,
  ADMIN_DEPARTMENT_MAP,
  ADMIN_TOOL_MAP,
  AdminTabId,
  getPinnedAdminTabs,
  getRecentAdminTabs,
  searchAdminTools,
} from '@/lib/adminNavigation';

interface AdminCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: AdminTabId;
  onNavigate: (tab: AdminTabId) => void;
}

export const AdminCommandPalette = ({
  open,
  onOpenChange,
  activeTab,
  onNavigate,
}: AdminCommandPaletteProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';
  const Arrow = isRTL ? ArrowLeft : ArrowRight;

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const recentTools = useMemo(
    () => getRecentAdminTabs().map((id) => ADMIN_TOOL_MAP[id]).filter(Boolean),
    [open]
  );

  const pinnedTools = useMemo(
    () => getPinnedAdminTabs().map((id) => ADMIN_TOOL_MAP[id]).filter(Boolean),
    [open]
  );

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchAdminTools(query);
  }, [query]);

  const flatSelectable = useMemo(() => {
    if (query.trim()) return results;
    const seen = new Set<AdminTabId>();
    const list = [];
    for (const item of [...recentTools, ...pinnedTools]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [query, results, recentTools, pinnedTools]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleSelect = (id: AdminTabId) => {
    onNavigate(id);
    onOpenChange(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (flatSelectable.length ? (prev + 1) % flatSelectable.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        flatSelectable.length ? (prev - 1 + flatSelectable.length) % flatSelectable.length : 0
      );
    } else if (e.key === 'Enter' && flatSelectable[selectedIndex]) {
      e.preventDefault();
      handleSelect(flatSelectable[selectedIndex].id);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir={dir}
        className="sm:max-w-2xl p-0 gap-0 overflow-hidden rounded-2xl border-border/80 shadow-2xl"
      >
        <DialogTitle className="sr-only">
          {isRTL ? 'البحث السريع في لوحة الإدارة' : 'Quick Search Admin Dashboard'}
        </DialogTitle>

        {/* Search Input Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b bg-muted/20">
          <Search className="w-5 h-5 text-primary shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={
              isRTL
                ? 'اكتب ما تريد الوصول إليه (مثال: دورات، كوبون، آيبان، سحب، دعم، ذكاء...)'
                : 'Type any tool or action (e.g., courses, coupon, IBAN, support, AI...)'
            }
            className="border-0 bg-transparent shadow-none focus-visible:ring-0 text-base h-9 px-0"
          />
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[11px] font-mono rounded bg-muted text-muted-foreground border">
            ESC
          </kbd>
        </div>

        {/* Body */}
        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {query.trim() ? (
            results.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm font-medium">
                  {isRTL ? 'لم يتم العثور على أداة مطابقة لبحثك' : 'No matching tools found'}
                </p>
                <p className="text-xs mt-1">
                  {isRTL
                    ? 'جرّب كلمات بسيطة مثل: مدفوعات، معلمين، طلاب، دورات، تقارير'
                    : 'Try simpler keywords like payments, teachers, students, courses, reports'}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-muted-foreground px-2 pb-1">
                  {isRTL ? `نتائج البحث (${results.length})` : `Search Results (${results.length})`}
                </p>
                {results.map((tool, idx) => {
                  const Icon = tool.icon;
                  const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
                  const isHighlighted = idx === selectedIndex;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleSelect(tool.id)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-start transition-colors ${
                        isHighlighted
                          ? 'bg-primary/10 text-foreground ring-1 ring-primary/30'
                          : 'hover:bg-muted/60 text-foreground'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          dept ? `${dept.accentBg} ${dept.accentText}` : 'bg-primary/10 text-primary'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold truncate">{tool.label[language]}</span>
                          {dept && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 font-medium shrink-0">
                              {dept.shortLabel[language]}
                            </Badge>
                          )}
                          {activeTab === tool.id && (
                            <Badge className="text-[10px] px-1.5 py-0 h-4 shrink-0">
                              {isRTL ? 'مفتوح الآن' : 'Current'}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {tool.description[language]}
                        </p>
                      </div>
                      <CornerDownLeft className="w-3.5 h-3.5 text-muted-foreground shrink-0 opacity-60" />
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <>
              {/* Quick Home Jump */}
              {activeTab !== 'overview' && (
                <button
                  type="button"
                  onClick={() => handleSelect('overview')}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-primary/5 hover:bg-primary/10 border border-primary/15 text-start transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                    <Home className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-bold">{isRTL ? 'العودة للرئيسية' : 'Back to Overview'}</div>
                    <div className="text-xs text-muted-foreground">
                      {isRTL ? 'الإحصائيات، التنبيهات العاجلة، والأقسام الستة' : 'KPIs, alerts, and the 6 departments'}
                    </div>
                  </div>
                  <Arrow className="w-4 h-4 text-primary" />
                </button>
              )}

              {/* Recent Pages */}
              {recentTools.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-2 text-[11px] font-semibold text-muted-foreground">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{isRTL ? 'آخر الصفحات المفتوحة' : 'Recently Visited'}</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {recentTools.map((tool) => {
                      const Icon = tool.icon;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => handleSelect(tool.id)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-muted/70 text-start transition-colors border border-transparent hover:border-border"
                        >
                          <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium truncate">{tool.label[language]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pinned Favorites */}
              {pinnedTools.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 px-2 text-[11px] font-semibold text-muted-foreground">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    <span>{isRTL ? 'الوصول السريع (المفضلة)' : 'Pinned Quick Access'}</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {pinnedTools.map((tool) => {
                      const Icon = tool.icon;
                      const dept = tool.department !== 'home' ? ADMIN_DEPARTMENT_MAP[tool.department] : null;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => handleSelect(tool.id)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-muted/70 text-start transition-colors border border-border/50"
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              dept ? `${dept.accentBg} ${dept.accentText}` : 'bg-primary/10 text-primary'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-sm font-medium truncate">{tool.label[language]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Department Filters */}
              <div className="space-y-1.5">
                <p className="px-2 text-[11px] font-semibold text-muted-foreground">
                  {isRTL ? 'تصفح حسب القسم (6 أقسام رئيسية)' : 'Browse by Department (6 Main Areas)'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ADMIN_DEPARTMENTS.map((dept) => {
                    const Icon = dept.icon;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => setQuery(dept.shortLabel[language])}
                        className="flex items-center gap-2 p-2.5 rounded-xl border border-border/60 hover:border-primary/40 hover:bg-muted/40 text-start transition-colors"
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${dept.accentBg} ${dept.accentText}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-bold truncate">{dept.label[language]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between px-4 py-2.5 border-t bg-muted/20 text-[11px] text-muted-foreground">
          <span>
            {isRTL ? 'جميع أدوات الإدارة الـ 43 متوفرة هنا بضغطة زر' : 'All 43 admin tools available instantly'}
          </span>
          <span className="hidden sm:inline font-mono">↑↓ • Enter • Ctrl+K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};
