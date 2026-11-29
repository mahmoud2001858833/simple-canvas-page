import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Home, ChevronLeft, ChevronRight, Star, Search } from 'lucide-react';
import {
  ADMIN_DEPARTMENT_MAP,
  ADMIN_TOOL_MAP,
  AdminTabId,
  getPinnedAdminTabs,
  getToolsByDepartment,
  togglePinnedAdminTab,
} from '@/lib/adminNavigation';
import { toast } from 'sonner';

interface AdminWorkspaceBarProps {
  activeTab: AdminTabId;
  onNavigate: (tab: AdminTabId) => void;
  onOpenSearch: () => void;
}

export const AdminWorkspaceBar = ({
  activeTab,
  onNavigate,
  onOpenSearch,
}: AdminWorkspaceBarProps) => {
  const { language, dir } = useLanguage();
  const isRTL = language === 'ar';
  const Separator = isRTL ? ChevronLeft : ChevronRight;

  const [pinnedTabs, setPinnedTabs] = useState<AdminTabId[]>(() => getPinnedAdminTabs());

  useEffect(() => {
    const sync = () => setPinnedTabs(getPinnedAdminTabs());
    window.addEventListener('admin-pinned-changed', sync);
    return () => window.removeEventListener('admin-pinned-changed', sync);
  }, []);

  if (activeTab === 'overview') return null;

  const currentTool = ADMIN_TOOL_MAP[activeTab];
  if (!currentTool || currentTool.department === 'home') return null;

  const department = ADMIN_DEPARTMENT_MAP[currentTool.department];
  const siblingTools = getToolsByDepartment(currentTool.department);
  const DeptIcon = department.icon;
  const CurrentIcon = currentTool.icon;
  const isPinned = pinnedTabs.includes(activeTab);

  const handleTogglePin = () => {
    const next = togglePinnedAdminTab(activeTab);
    setPinnedTabs(next);
    toast.success(
      next.includes(activeTab)
        ? isRTL
          ? `تم تثبيت «${currentTool.label.ar}» في الوصول السريع`
          : `Pinned "${currentTool.label.en}" to quick access`
        : isRTL
          ? `تمت إزالة «${currentTool.label.ar}» من المفضلة`
          : `Removed "${currentTool.label.en}" from favorites`
    );
  };

  return (
    <div
      dir={dir}
      className="mb-6 rounded-2xl border border-border/70 bg-card/90 backdrop-blur-sm shadow-sm overflow-hidden"
    >
      {/* Top Context & Breadcrumb Row */}
      <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('overview')}
            className="rounded-xl gap-1.5 shrink-0 h-9 px-3 border-border/80 hover:bg-primary/5 hover:text-primary hover:border-primary/30"
          >
            <Home className="w-4 h-4" />
            <span className="text-xs font-semibold">{isRTL ? 'الرئيسية' : 'Home'}</span>
          </Button>

          <Separator className="w-4 h-4 text-muted-foreground/60 shrink-0 hidden sm:block" />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant="secondary"
                className={`gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg border-0 ${department.badgeBg}`}
              >
                <DeptIcon className="w-3 h-3" />
                {department.label[language]}
              </Badge>
              <Separator className="w-3.5 h-3.5 text-muted-foreground/50" />
              <h1 className="text-base sm:text-lg font-extrabold text-foreground flex items-center gap-1.5 truncate">
                <CurrentIcon className={`w-4 h-4 shrink-0 ${department.accentText}`} />
                <span className="truncate">{currentTool.label[language]}</span>
              </h1>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {currentTool.description[language]}
            </p>
          </div>
        </div>

        {/* Right Actions: Pin & Quick Search */}
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleTogglePin}
            className={`rounded-xl h-8 px-2.5 text-xs gap-1.5 ${
              isPinned
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            title={isRTL ? 'تثبيت في المفضلة للوصول السريع' : 'Pin to quick access'}
          >
            <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-500 text-amber-500' : ''}`} />
            <span className="hidden md:inline">
              {isPinned ? (isRTL ? 'مثبّت في المفضلة' : 'Pinned') : isRTL ? 'تثبيت' : 'Pin'}
            </span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={onOpenSearch}
            className="rounded-xl h-8 px-2.5 text-xs gap-1.5 border-border/80 text-muted-foreground hover:text-foreground"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{isRTL ? 'انتقال سريع' : 'Quick Jump'}</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.2 bg-muted rounded text-[10px] font-mono">
              ⌘K
            </kbd>
          </Button>
        </div>
      </div>

      {/* Sibling Sub-Tabs Strip for the Current Department */}
      <div className="px-3 py-2 bg-muted/25 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        {siblingTools.map((tool) => {
          const Icon = tool.icon;
          const isCurrent = tool.id === activeTab;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onNavigate(tool.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all ${
                isCurrent
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-background/90 border border-transparent hover:border-border/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tool.label[language]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
