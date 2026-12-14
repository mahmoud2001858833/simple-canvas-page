import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Percent,
  Plus,
  Trash2,
  Edit3,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Calculator,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PlatformTax,
  usePlatformTaxes,
  useSavePlatformTaxes,
  calculateOfferTaxSplit,
} from '@/lib/taxService';

export const TaxManagement = ({ compact = false }: { compact?: boolean }) => {
  const { dir } = useLanguage();
  const isRTL = dir === 'rtl';
  const { taxes, activeTaxes, totalActiveTaxRate, isLoading } = usePlatformTaxes();
  const saveMutation = useSavePlatformTaxes();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<PlatformTax | null>(null);
  const [taxName, setTaxName] = useState('');
  const [taxNameEn, setTaxNameEn] = useState('');
  const [taxRate, setTaxRate] = useState('');
  const [taxDescription, setTaxDescription] = useState('');
  const [taxActive, setTaxActive] = useState(true);

  // Live preview simulator state
  const [samplePrice, setSamplePrice] = useState('200');
  const [sampleTeacherPct, setSampleTeacherPct] = useState('70');

  const openAddDialog = () => {
    setEditingTax(null);
    setTaxName('');
    setTaxNameEn('');
    setTaxRate('');
    setTaxDescription('');
    setTaxActive(true);
    setDialogOpen(true);
  };

  const openEditDialog = (tax: PlatformTax) => {
    setEditingTax(tax);
    setTaxName(tax.name);
    setTaxNameEn(tax.name_en || '');
    setTaxRate(String(tax.rate));
    setTaxDescription(tax.description || '');
    setTaxActive(tax.is_active);
    setDialogOpen(true);
  };

  const handleSaveTax = async () => {
    const trimmedName = taxName.trim();
    const rateNum = Number(taxRate);

    if (!trimmedName) {
      toast.error(isRTL ? 'يرجى إدخال اسم الضريبة' : 'Please enter the tax name');
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum <= 0 || rateNum >= 100) {
      toast.error(isRTL ? 'يرجى إدخال نسبة مئوية صحيحة أكبر من 0 وأقل من 100' : 'Please enter a valid percentage between 0 and 100');
      return;
    }

    const now = new Date().toISOString();
    let updated: PlatformTax[];
    if (editingTax) {
      updated = taxes.map((t) =>
        t.id === editingTax.id
          ? {
              ...t,
              name: trimmedName,
              name_en: taxNameEn.trim() || undefined,
              rate: Math.round(rateNum * 100) / 100,
              description: taxDescription.trim() || undefined,
              is_active: taxActive,
              updated_at: now,
            }
          : t
      );
    } else {
      const newTax: PlatformTax = {
        id: crypto.randomUUID(),
        name: trimmedName,
        name_en: taxNameEn.trim() || undefined,
        rate: Math.round(rateNum * 100) / 100,
        description: taxDescription.trim() || undefined,
        is_active: taxActive,
        created_at: now,
        updated_at: now,
      };
      updated = [...taxes, newTax];
    }

    try {
      await saveMutation.mutateAsync(updated);
      toast.success(
        editingTax
          ? isRTL
            ? 'تم تحديث الضريبة وتطبيقها على النظام المالي بالكامل'
            : 'Tax updated and applied system-wide'
          : isRTL
            ? 'تمت إضافة الضريبة وتطبيقها تلقائياً على دفتر الحسابات وغرفة المفاوضة'
            : 'Tax added and applied across ledger & negotiations'
      );
      setDialogOpen(false);
    } catch (err: any) {
      toast.error((isRTL ? 'فشل حفظ الضريبة: ' : 'Failed to save tax: ') + (err?.message || ''));
    }
  };

  const handleToggleTax = async (taxId: string, nextActive: boolean) => {
    const updated = taxes.map((t) =>
      t.id === taxId ? { ...t, is_active: nextActive, updated_at: new Date().toISOString() } : t
    );
    try {
      await saveMutation.mutateAsync(updated);
      toast.success(
        nextActive
          ? isRTL
            ? 'تم تفعيل الضريبة على جميع الحسابات'
            : 'Tax enabled across all accounts'
          : isRTL
            ? 'تم تعطيل الضريبة مؤقتاً'
            : 'Tax disabled'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Error updating tax');
    }
  };

  const handleDeleteTax = async (tax: PlatformTax) => {
    const updated = taxes.filter((t) => t.id !== tax.id);
    try {
      await saveMutation.mutateAsync(updated);
      toast.success(isRTL ? `تم حذف "${tax.name}" بنجاح` : `Deleted "${tax.name}"`);
    } catch (err: any) {
      toast.error(err?.message || 'Error deleting tax');
    }
  };

  const handleQuickPreset = async (name: string, nameEn: string, rate: number, description: string) => {
    const exists = taxes.some((t) => t.name.trim() === name.trim());
    if (exists) {
      toast.info(isRTL ? 'هذه الضريبة مضافة بالفعل' : 'This tax is already added');
      return;
    }
    const now = new Date().toISOString();
    const updated: PlatformTax[] = [
      ...taxes,
      {
        id: crypto.randomUUID(),
        name,
        name_en: nameEn,
        rate,
        description,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ];
    try {
      await saveMutation.mutateAsync(updated);
      toast.success(isRTL ? `تمت إضافة ${name} (${rate}%) وتفعيلها بالنظام` : `Added ${nameEn} (${rate}%)`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add tax');
    }
  };

  const previewSplit = calculateOfferTaxSplit({
    grossRevenue: Math.max(0, Number(samplePrice) || 0),
    model: 'percentage',
    percentageRate: Math.max(0, Math.min(100, Number(sampleTeacherPct) || 0)),
    taxes,
  });

  const formatSAR = (amount: number) =>
    `${amount.toLocaleString('ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${isRTL ? 'ر.س' : 'SAR'}`;

  return (
    <div className="space-y-6" dir={dir}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className={`${compact ? 'text-xl' : 'text-2xl md:text-3xl'} font-bold flex items-center gap-2.5`}>
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Receipt className="w-6 h-6" />
            </div>
            {isRTL ? 'إدارة الضرائب والرسوم النظامية' : 'Platform Taxes Management'}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {isRTL
              ? 'أضف أي ضريبة بالاسم والنسبة المئوية ليطبقها النظام تلقائياً على دفتر الحسابات، أرباح الدورات، أرباح ومستحقات المعلمين، مستحقات الطلاب، وغرفة المفاوضة.'
              : 'Configure platform taxes by name and percentage. Active taxes apply automatically across the accounting ledger, course/teacher/platform earnings, student refunds, and negotiations.'}
          </p>
        </div>

        <Button
          onClick={openAddDialog}
          className="gap-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold shadow-md"
        >
          <Plus className="w-4 h-4" />
          {isRTL ? 'إضافة ضريبة جديدة' : 'Add New Tax'}
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-transparent">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {isRTL ? 'إجمالي نسبة الضرائب المفعّلة' : 'Total Active Tax Rate'}
              </p>
              <p className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">
                {totalActiveTaxRate}%
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {isRTL ? 'تُطبق تلقائياً على جميع الحسابات' : 'Applied system-wide automatically'}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-600">
              <Percent className="w-7 h-7" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {isRTL ? 'الضرائب النشطة حالياً' : 'Active Taxes'}
              </p>
              <p className="text-3xl font-black text-emerald-600 mt-1">{activeTaxes.length}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {isRTL ? `من أصل ${taxes.length} ضريبة مسجّلة` : `Out of ${taxes.length} configured`}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="w-7 h-7" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {isRTL ? 'نطاق الربط التلقائي' : 'Auto-Sync Scope'}
              </p>
              <p className="text-sm font-bold text-primary mt-1.5">
                {isRTL ? 'دفتر الحسابات + الأرباح + المفاوضة' : 'Ledger + Earnings + Negotiations'}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {isRTL ? 'عرض كامل قبل وبعد الضريبة المخصومة' : 'Full before & after tax breakdown'}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-primary/15 text-primary">
              <ShieldCheck className="w-7 h-7" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Presets */}
      <Card className="border-dashed">
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>{isRTL ? 'إضافة سريعة لضرائب شائعة:' : 'Quick presets:'}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() =>
                handleQuickPreset(
                  'ضريبة القيمة المضافة',
                  'Value Added Tax (VAT)',
                  15,
                  'ضريبة القيمة المضافة النظامية في المملكة العربية السعودية'
                )
              }
              className="gap-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              {isRTL ? 'ضريبة القيمة المضافة (15%)' : 'VAT (15%)'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={() =>
                handleQuickPreset(
                  'رسوم بوابة الدفع',
                  'Payment Gateway Fee',
                  2.5,
                  'رسوم معالجة المدفوعات الإلكترونية (مدى / فيزا / ماستركارد)'
                )
              }
              className="gap-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              {isRTL ? 'رسوم بوابة الدفع (2.5%)' : 'Gateway Fee (2.5%)'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Taxes List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {isRTL ? 'قائمة الضرائب المعرّفة في النظام' : 'Configured System Taxes'}
          </CardTitle>
          <CardDescription>
            {isRTL
              ? 'يمكنك تفعيل أو تعطيل أو تعديل أي ضريبة في أي وقت وسينعكس ذلك فوراً على جميع التقارير المالية.'
              : 'Toggle, edit, or remove any tax at any time; changes reflect immediately in all financial screens.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : taxes.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed rounded-2xl bg-muted/20">
              <Receipt className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
              <p className="font-bold text-base">
                {isRTL ? 'لم يتم إضافة أي ضرائب بعد' : 'No taxes configured yet'}
              </p>
              <p className="text-xs text-muted-foreground mt-1 mb-4 max-w-md mx-auto">
                {isRTL
                  ? 'اضغط على "إضافة ضريبة جديدة" وأدخل اسم الضريبة ونسبتها المئوية ليتعرف عليها النظام المالي بالكامل.'
                  : 'Click "Add New Tax" to define a tax name and percentage for the entire financial system.'}
              </p>
              <Button onClick={openAddDialog} className="gap-2">
                <Plus className="w-4 h-4" />
                {isRTL ? 'إضافة أول ضريبة' : 'Add First Tax'}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {taxes.map((tax) => (
                <div
                  key={tax.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border transition-all ${
                    tax.is_active
                      ? 'bg-card border-amber-500/30 shadow-sm'
                      : 'bg-muted/30 border-border/60 opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 ${
                        tax.is_active
                          ? 'bg-amber-500/15 text-amber-600'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <Percent className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-base">{tax.name}</h3>
                        <Badge
                          className={
                            tax.is_active
                              ? 'bg-amber-500 text-white font-bold text-xs'
                              : 'bg-muted text-muted-foreground text-xs'
                          }
                        >
                          {tax.rate}%
                        </Badge>
                        {tax.is_active ? (
                          <Badge variant="outline" className="text-[11px] border-emerald-500/40 text-emerald-600 bg-emerald-500/5">
                            {isRTL ? 'مفعّلة ومطبّقة' : 'Active'}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[11px]">
                            {isRTL ? 'معطّلة' : 'Inactive'}
                          </Badge>
                        )}
                      </div>
                      {tax.name_en && (
                        <p className="text-xs text-muted-foreground mt-0.5">{tax.name_en}</p>
                      )}
                      {tax.description && (
                        <p className="text-xs text-muted-foreground mt-1">{tax.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        {tax.is_active ? (isRTL ? 'مفعّلة' : 'On') : isRTL ? 'معطّلة' : 'Off'}
                      </span>
                      <Switch
                        checked={tax.is_active}
                        disabled={saveMutation.isPending}
                        onCheckedChange={(checked) => handleToggleTax(tax.id, checked)}
                      />
                    </div>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-8 w-8"
                      onClick={() => openEditDialog(tax)}
                      title={isRTL ? 'تعديل' : 'Edit'}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={saveMutation.isPending}
                      onClick={() => handleDeleteTax(tax)}
                      title={isRTL ? 'حذف' : 'Delete'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Live Financial Impact Simulator */}
      <Card className="border-primary/25 bg-gradient-to-br from-primary/5 via-background to-amber-500/5">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="w-5 h-5 text-primary" />
            {isRTL ? 'معاينة فورية لتطبيق الضريبة على دورة وتوزيع الأرباح' : 'Live Tax Application Preview'}
          </CardTitle>
          <CardDescription>
            {isRTL
              ? 'يوضح كيف يحسب النظام المبالغ قبل الضريبة وبعد الضريبة المخصومة في دفتر الحسابات وغرفة المفاوضة.'
              : 'Preview how gross amounts, active taxes, teacher share (before-tax offer), and platform net are calculated.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">{isRTL ? 'سعر الدورة التجريبي قبل الضريبة (ر.س)' : 'Sample Course Price Before Tax (SAR)'}</Label>
              <Input
                type="number"
                min="0"
                value={samplePrice}
                onChange={(e) => setSamplePrice(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{isRTL ? 'نسبة المعلم في العرض (قبل الضريبة %)' : 'Teacher Share Offer (Before Tax %)'}</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={sampleTeacherPct}
                onChange={(e) => setSampleTeacherPct(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-background border space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">{isRTL ? 'إيراد الدورة' : 'Course Revenue'}</p>
              <div className="flex justify-between text-xs">
                <span>{isRTL ? 'قبل الضريبة:' : 'Before Tax:'}</span>
                <span className="font-bold">{formatSAR(previewSplit.revenue.grossAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-rose-600">
                <span>{isRTL ? `الضريبة (${previewSplit.revenue.totalTaxRate}%):` : `Tax (${previewSplit.revenue.totalTaxRate}%):`}</span>
                <span className="font-bold">-{formatSAR(previewSplit.revenue.totalTaxAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-primary border-t pt-1.5">
                <span>{isRTL ? 'بعد الضريبة:' : 'After Tax:'}</span>
                <span>{formatSAR(previewSplit.revenue.netAfterTax)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-background border space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">{isRTL ? 'حصة المعلم' : 'Teacher Share'}</p>
              <div className="flex justify-between text-xs">
                <span>{isRTL ? 'قبل الضريبة:' : 'Before Tax:'}</span>
                <span className="font-bold">{formatSAR(previewSplit.teacher.grossAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-rose-600">
                <span>{isRTL ? 'الضريبة المخصومة:' : 'Tax Deducted:'}</span>
                <span className="font-bold">-{formatSAR(previewSplit.teacher.totalTaxAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-600 border-t pt-1.5">
                <span>{isRTL ? 'الصافي بعد الضريبة:' : 'Net After Tax:'}</span>
                <span>{formatSAR(previewSplit.teacher.netAfterTax)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-background border space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">{isRTL ? 'حصة المنصة' : 'Platform Share'}</p>
              <div className="flex justify-between text-xs">
                <span>{isRTL ? 'قبل الضريبة:' : 'Before Tax:'}</span>
                <span className="font-bold">{formatSAR(previewSplit.platform.grossAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-rose-600">
                <span>{isRTL ? 'الضريبة المخصومة:' : 'Tax Deducted:'}</span>
                <span className="font-bold">-{formatSAR(previewSplit.platform.totalTaxAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-amber-600 border-t pt-1.5">
                <span>{isRTL ? 'الصافي بعد الضريبة:' : 'Net After Tax:'}</span>
                <span>{formatSAR(previewSplit.platform.netAfterTax)}</span>
              </div>
            </div>
          </div>

          {previewSplit.revenue.appliedTaxes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-muted-foreground font-medium">
                {isRTL ? 'تفصيل الضرائب المخصومة:' : 'Itemized Taxes:'}
              </span>
              {previewSplit.revenue.appliedTaxes.map((t) => (
                <Badge key={t.id} variant="outline" className="bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300">
                  {t.name} ({t.rate}%): -{formatSAR(t.amount)}
                </Badge>
              ))}
            </div>
          )}

          {totalActiveTaxRate === 0 && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {isRTL
                  ? 'لا توجد ضرائب مفعّلة حالياً (النسبة 0%). عند إضافة ضريبة ستُحسب فوراً في المعاينة وفي كل دفتر الحسابات.'
                  : 'No active taxes currently (0%). Once you add a tax, all breakdowns update immediately.'}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Tax Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md" dir={dir}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-amber-500" />
              {editingTax
                ? isRTL
                  ? 'تعديل الضريبة'
                  : 'Edit Tax'
                : isRTL
                  ? 'إضافة ضريبة جديدة'
                  : 'Add New Tax'}
            </DialogTitle>
            <DialogDescription>
              {isRTL
                ? 'أدخل اسم الضريبة ونسبتها المئوية ليتم تطبيقها على جميع الحسابات والأرباح في المنصة.'
                : 'Enter the tax name and percentage rate to apply across platform finances.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>{isRTL ? 'اسم الضريبة *' : 'Tax Name *'}</Label>
              <Input
                placeholder={isRTL ? 'مثال: ضريبة القيمة المضافة' : 'e.g. Value Added Tax (VAT)'}
                value={taxName}
                onChange={(e) => setTaxName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{isRTL ? 'النسبة المئوية (%) *' : 'Percentage Rate (%) *'}</Label>
              <div className="relative">
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="99.99"
                  placeholder="15"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="pe-10"
                />
                <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">%</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{isRTL ? 'الاسم بالإنجليزية (اختياري)' : 'English Name (optional)'}</Label>
              <Input
                placeholder="VAT 15%"
                value={taxNameEn}
                onChange={(e) => setTaxNameEn(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{isRTL ? 'وصف مختصر (اختياري)' : 'Description (optional)'}</Label>
              <Input
                placeholder={isRTL ? 'مثال: تطبق على كافة مبيعات الدورات' : 'e.g. Applied to all course sales'}
                value={taxDescription}
                onChange={(e) => setTaxDescription(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40 border">
              <div>
                <p className="text-sm font-semibold">{isRTL ? 'تفعيل الضريبة فوراً' : 'Activate Immediately'}</p>
                <p className="text-xs text-muted-foreground">
                  {isRTL ? 'تُطبق على دفتر الحسابات وغرفة المفاوضة' : 'Applies to ledger & negotiation room'}
                </p>
              </div>
              <Switch checked={taxActive} onCheckedChange={setTaxActive} />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {isRTL ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              onClick={handleSaveTax}
              disabled={saveMutation.isPending}
              className="gap-2 bg-amber-600 hover:bg-amber-700 text-white font-bold"
            >
              {saveMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingTax
                ? isRTL
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isRTL
                  ? 'إضافة وتفعيل الضريبة'
                  : 'Add & Apply Tax'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
