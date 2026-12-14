import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import {
  Percent,
  Banknote,
  Layers,
  Calculator,
  Send,
  Loader2,
  Coins,
  Check,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PayoutType,
  requestPayoutModel,
  sendLifecycleEmail,
} from '@/lib/teacherLifecycleService';
import { DEFAULT_PERCENTAGE_RATE } from '@/lib/teacherJoinService';
import { OfferTaxBreakdownCard } from '@/components/negotiation/OfferTaxBreakdownCard';
import { useLanguage } from '@/contexts/LanguageContext';

interface TeacherEarningsOfferModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacherId: string;
  teacherEmail?: string;
  teacherName?: string;
  onSubmitted: () => void;
}

const sar = (n: number) => new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 0 }).format(n);

export const TeacherEarningsOfferModal: React.FC<TeacherEarningsOfferModalProps> = ({
  open,
  onOpenChange,
  teacherId,
  teacherEmail,
  teacherName,
  onSubmitted,
}) => {
  const { dir } = useLanguage();
  const [payoutType, setPayoutType] = useState<PayoutType>('percentage');
  const [percentageRate, setPercentageRate] = useState<string>(String(DEFAULT_PERCENTAGE_RATE));
  const [fixedAmount, setFixedAmount] = useState<string>('3000');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Interactive Earnings Calculator (visible ONLY to signed-in teachers inside their account!)
  const [calcStudents, setCalcStudents] = useState(60);
  const [calcPrice, setCalcPrice] = useState(150);
  const activePct = Math.max(1, Math.min(100, Number(percentageRate) || DEFAULT_PERCENTAGE_RATE));
  const estimatedBeforeTax = Math.round(calcStudents * calcPrice * (activePct / 100));

  const options: { id: PayoutType; title: string; desc: string; icon: typeof Percent; badge?: string }[] = [
    {
      id: 'percentage',
      title: 'نسبة من المبيعات',
      desc: 'نسبة متصاعدة من كل اشتراك طالب (تُحتسب قبل الضريبة).',
      icon: Percent,
      badge: 'الأكثر اختياراً',
    },
    {
      id: 'fixed_per_course',
      title: 'مبلغ مقطوع للدورة',
      desc: 'مبلغ ثابت ومضمون مقابل إعداد وتسليم الدورة كاملة.',
      icon: Banknote,
    },
    {
      id: 'hybrid',
      title: 'نموذج هجين',
      desc: 'مبلغ مقدّم ثابت + نسبة مستمرة من مبيعات الدورة.',
      icon: Layers,
    },
  ];

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const pctNum = payoutType === 'fixed_per_course' ? undefined : Number(percentageRate);
    const fixedNum = payoutType === 'percentage' ? undefined : Number(fixedAmount);

    if (payoutType !== 'fixed_per_course' && (!pctNum || pctNum <= 0 || pctNum > 100)) {
      toast.error('يرجى تحديد نسبة مئوية صحيحة بين 1% و 100%');
      return;
    }
    if (payoutType !== 'percentage' && (!fixedNum || fixedNum <= 0)) {
      toast.error('يرجى إدخال المبلغ المقطوع المقترح للدورة');
      return;
    }

    setSubmitting(true);
    try {
      await requestPayoutModel({
        teacherId,
        requestedType: payoutType,
        percentageRate: pctNum,
        fixedAmount: fixedNum,
        notes: notes.trim(),
      });

      if (teacherEmail) {
        sendLifecycleEmail({
          type: 'teacher_payout_submitted',
          toEmail: teacherEmail,
          toName: teacherName || 'أستاذنا الفاضل',
          fixedAmount: fixedNum,
          percentageRate: pctNum,
          userId: teacherId,
        }).catch(() => {});
      }

      toast.success('تم إرسال عرض الأرباح للإدارة المالية! يمكنك الآن إنشاء دورتك مباشرة.');
      onOpenChange(false);
      onSubmitted();
    } catch (err: any) {
      toast.error(err?.message || 'تعذر إرسال العرض حالياً، حاول مرة أخرى');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6"
        dir={dir}
      >
        <DialogHeader className="text-start">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge className="bg-amber-500 text-white font-bold text-xs gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              الخطوة الأولى قبل إنشاء دورتك
            </Badge>
            <Badge variant="outline" className="text-xs border-amber-300 text-amber-800 bg-amber-50">
              تُحتسب جميع العروض قبل الضريبة
            </Badge>
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-black flex items-center gap-2">
            <Coins className="w-6 h-6 text-amber-500" />
            تفاصيل الأرباح وتحديد عرضك المالي
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            احسب أرباحك التقديرية، واختر نموذج العوائد الأنسب لك لإرساله فوراً للإدارة المالية (ويمكنك التفاوض عليه في أي وقت عبر غرفة المفاوضة)، ثم تابع إنشاء دورتك مباشرة.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-5 mt-2">
          {/* Interactive Earnings Calculator (Private to logged-in teachers!) */}
          <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950 via-teal-900 to-green-950 text-white p-5 grid md:grid-cols-2 gap-6 items-center">
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                <Calculator className="w-4 h-4" />
                حاسبة الأرباح التقديرية (قبل الضريبة)
              </div>
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-white/80">عدد الطلاب المتوقع شهرياً</span>
                  <span className="font-bold text-amber-300">{sar(calcStudents)} طالب</span>
                </div>
                <Slider
                  value={[calcStudents]}
                  min={5}
                  max={500}
                  step={5}
                  onValueChange={([v]) => setCalcStudents(v)}
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-white/80">سعر اشتراك الدورة</span>
                  <span className="font-bold text-amber-300">{sar(calcPrice)} ر.س</span>
                </div>
                <Slider
                  value={[calcPrice]}
                  min={50}
                  max={600}
                  step={10}
                  onValueChange={([v]) => setCalcPrice(v)}
                />
              </div>
            </div>

            <div className="text-center rounded-xl bg-white/10 border border-white/15 p-5 backdrop-blur-xs">
              <p className="text-xs text-white/75">أرباحك التقديرية شهرياً (قبل الضريبة)</p>
              <p className="text-4xl font-black text-amber-300 mt-2">{sar(estimatedBeforeTax)}</p>
              <p className="text-xs text-white/90 mt-1">ريال سعودي</p>
              <p className="text-[11px] text-white/60 mt-2">
                على أساس نسبة {activePct}% (قبل الضريبة) — تقديري للتوضيح
              </p>
            </div>
          </div>

          {/* 3 Payout Options */}
          <div className="space-y-2">
            <Label className="text-sm font-bold">1. اختر نموذج الأرباح المفضل لك:</Label>
            <div className="grid sm:grid-cols-3 gap-3">
              {options.map((opt) => {
                const Icon = opt.icon;
                const active = payoutType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPayoutType(opt.id)}
                    className={`relative text-start rounded-xl border-2 p-4 transition-all ${
                      active
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/20 shadow-sm'
                        : 'border-border hover:border-amber-400/50 bg-card'
                    }`}
                  >
                    {opt.badge && (
                      <span className="absolute -top-2.5 end-3 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                        {opt.badge}
                      </span>
                    )}
                    {active && (
                      <span className="absolute top-3 end-3 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                    <Icon className={`w-5 h-5 ${active ? 'text-amber-600' : 'text-muted-foreground'}`} />
                    <p className="font-bold text-sm mt-2">{opt.title}</p>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Numeric Inputs */}
          <div className="grid sm:grid-cols-2 gap-4">
            {payoutType !== 'fixed_per_course' && (
              <div className="space-y-2">
                <Label className="text-xs font-bold">النسبة المقترحة للمعلم (قبل الضريبة %)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {['70', '75', '80', '85'].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setPercentageRate(v)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        percentageRate === v
                          ? 'bg-amber-500 text-white'
                          : 'bg-muted text-foreground hover:bg-muted/80'
                      }`}
                    >
                      {v}%
                    </button>
                  ))}
                </div>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={percentageRate}
                  onChange={(e) => setPercentageRate(e.target.value)}
                  className="font-mono"
                />
              </div>
            )}

            {payoutType !== 'percentage' && (
              <div className="space-y-2">
                <Label className="text-xs font-bold">
                  {payoutType === 'hybrid'
                    ? 'المبلغ المقدّم الأساسي (قبل الضريبة - ر.س)'
                    : 'المبلغ المقطوع المقترح للدورة (قبل الضريبة - ر.س)'}
                </Label>
                <Input
                  type="number"
                  min={100}
                  step={100}
                  value={fixedAmount}
                  onChange={(e) => setFixedAmount(e.target.value)}
                  placeholder="3000"
                  className="font-mono"
                />
              </div>
            )}
          </div>

          {/* Transparent Before/After Tax Breakdown */}
          <OfferTaxBreakdownCard
            compact
            percentageRate={payoutType === 'fixed_per_course' ? null : Number(percentageRate) || 0}
            fixedAmount={payoutType === 'percentage' ? null : Number(fixedAmount) || 0}
            model={payoutType}
            defaultCoursePrice={calcPrice}
          />

          {/* Optional Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">ملاحظات أو مقترح خاص للإدارة (اختياري)</Label>
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: لدي خبرة 5 سنوات وعدد طلاب كبير، وأقترح هذه النسبة..."
              className="text-xs"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onSubmitted();
              }}
              className="text-xs text-muted-foreground"
            >
              متابعة إنشاء الدورة وتحديد العرض لاحقاً
            </Button>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold gap-2 px-6 h-11 shadow-md"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>إرسال العرض للإدارة ومتابعة إنشاء الدورة</span>
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
