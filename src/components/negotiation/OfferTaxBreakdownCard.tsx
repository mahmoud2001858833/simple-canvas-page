import React, { useState } from 'react';
import { Receipt, Percent, Calculator, ShieldCheck, Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { usePlatformTaxes, calculateOfferTaxSplit } from '@/lib/taxService';

interface OfferTaxBreakdownCardProps {
  percentageRate?: number | null;
  fixedAmount?: number | null;
  model?: 'percentage' | 'fixed_per_course' | 'hybrid';
  compact?: boolean;
  defaultCoursePrice?: number;
}

export const OfferTaxBreakdownCard: React.FC<OfferTaxBreakdownCardProps> = ({
  percentageRate,
  fixedAmount,
  model,
  compact = false,
  defaultCoursePrice = 200,
}) => {
  const { taxes, activeTaxes, totalActiveTaxRate } = usePlatformTaxes();
  const [samplePrice, setSamplePrice] = useState<string>(String(defaultCoursePrice));

  const pct = Number(percentageRate) || 0;
  const fixed = Number(fixedAmount) || 0;
  const resolvedModel: 'percentage' | 'fixed_per_course' | 'hybrid' =
    model ||
    (fixed > 0 && pct > 0
      ? 'hybrid'
      : fixed > 0
        ? 'fixed_per_course'
        : 'percentage');

  const gross = Math.max(0, Number(samplePrice) || 0);
  const split = calculateOfferTaxSplit({
    grossRevenue: resolvedModel === 'fixed_per_course' ? Math.max(gross, fixed) : gross,
    model: resolvedModel,
    percentageRate: pct,
    fixedAmount: fixed,
    taxes,
  });

  const fmt = (n: number) =>
    `${n.toLocaleString('ar-SA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;

  return (
    <div className={`rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-slate-50/70 ${compact ? 'p-3.5 space-y-3' : 'p-4 space-y-3.5'} text-start`}>
      {/* Top Badge & Mechanism Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-900">
              آلية العرض المالي والضرائب النظامية
            </p>
            <p className="text-[11px] text-slate-500">
              توضيح شفاف للمبالغ قبل وبعد خصم الضريبة
            </p>
          </div>
        </div>
        <Badge className="bg-amber-500 text-white font-bold text-[11px] px-2.5 py-0.5 shadow-xs">
          العرض يُحتسب قبل الضريبة
        </Badge>
      </div>

      {/* Explicit Before-Tax Clarification Box */}
      <div className="rounded-xl bg-white border border-amber-200/70 p-3 space-y-2 text-xs">
        <div className="flex items-start gap-2 text-slate-700">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed text-[11px]">
            <strong className="text-slate-900">قاعدة الاحتساب:</strong> جميع النسب والمبالغ المتفاوض عليها في هذه الغرفة تمثل{' '}
            <strong className="text-amber-800">قيمة العرض قبل الضريبة (Before Tax)</strong>، وتُخصم الضرائب المعتمدة في المنصة أدناه بوضوح في دفتر الحسابات.
          </p>
        </div>

        {/* Active Taxes List */}
        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
              <Percent className="w-3.5 h-3.5 text-rose-500" />
              الضرائب المفعّلة حالياً في المنصة:
            </span>
            <Badge
              variant="outline"
              className={`text-[11px] font-bold ${
                totalActiveTaxRate > 0
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              الإجمالي: {totalActiveTaxRate}%
            </Badge>
          </div>

          {activeTaxes.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              لا توجد ضرائب مفعّلة حالياً (0%). عند إضافة أي ضريبة من الإدارة ستظهر هنا تلقائياً.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeTaxes.map((t) => (
                <Badge
                  key={t.id}
                  variant="outline"
                  className="bg-rose-50/70 border-rose-200 text-rose-800 text-[11px] font-semibold"
                >
                  {t.name}: {t.rate}%
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Numeric Example */}
      {(pct > 0 || fixed > 0) && (
        <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-amber-600" />
              مثال تطبيقي مباشر على هذا العرض:
            </span>
            {resolvedModel !== 'fixed_per_course' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500">سعر الدورة قبل الضريبة:</span>
                <Input
                  type="number"
                  min={10}
                  step={10}
                  value={samplePrice}
                  onChange={(e) => setSamplePrice(e.target.value)}
                  className="w-20 h-7 text-xs font-mono text-center bg-slate-50 border-slate-300 px-1.5"
                />
                <span className="text-[11px] font-bold text-slate-600">ر.س</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
            {/* Teacher Side */}
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
              <p className="font-bold text-emerald-900">حصة المعلم</p>
              <div className="flex justify-between text-slate-700">
                <span>قبل الضريبة ({resolvedModel === 'fixed_per_course' ? 'مقطوع' : `${pct}%`}):</span>
                <span className="font-mono font-bold text-slate-900">{fmt(split.teacher.grossAmount)}</span>
              </div>
              {totalActiveTaxRate > 0 && (
                <>
                  <div className="flex justify-between text-rose-600">
                    <span>الضريبة المخصومة ({totalActiveTaxRate}%):</span>
                    <span className="font-mono font-bold">-{fmt(split.teacher.totalTaxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-800 font-extrabold border-t border-emerald-200 pt-1">
                    <span>صافي المعلم بعد الضريبة:</span>
                    <span className="font-mono">{fmt(split.teacher.netAfterTax)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Platform Side */}
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <p className="font-bold text-slate-800">حصة المنصة</p>
              {resolvedModel === 'fixed_per_course' ? (
                <p className="text-slate-600 leading-relaxed">
                  يُستحق للمعلم مبلغ ثابت {fmt(fixed)} قبل الضريبة
                  {totalActiveTaxRate > 0 ? ` (${fmt(split.teacher.netAfterTax)} بعد خصم ضريبة ${totalActiveTaxRate}%)` : ''} عن كامل الدورة.
                </p>
              ) : (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>قبل الضريبة ({Math.max(0, 100 - pct)}%):</span>
                    <span className="font-mono font-bold text-slate-900">{fmt(split.platform.grossAmount)}</span>
                  </div>
                  {totalActiveTaxRate > 0 && (
                    <>
                      <div className="flex justify-between text-rose-600">
                        <span>الضريبة المخصومة ({totalActiveTaxRate}%):</span>
                        <span className="font-mono font-bold">-{fmt(split.platform.totalTaxAmount)}</span>
                      </div>
                      <div className="flex justify-between text-amber-800 font-extrabold border-t border-slate-200 pt-1">
                        <span>صافي المنصة بعد الضريبة:</span>
                        <span className="font-mono">{fmt(split.platform.netAfterTax)}</span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>تُطبَّق نفس هذه النسب والضرائب تلقائياً في دفتر الحسابات المحاسبي لكلا الطرفين.</span>
          </div>
        </div>
      )}
    </div>
  );
};
