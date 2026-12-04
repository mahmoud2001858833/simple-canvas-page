import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CreditCard, Lock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { periodUsedPercent, planIsOngoing, timeLeft, type MonthlyPlanLike } from '@/lib/installmentTimer';

export interface MonthlyPlanRow extends MonthlyPlanLike {
  id: string;
  course_id: string;
  user_id: string;
  total_amount?: number | string | null;
}

/** The student's monthly installment plan for a course (null when they pay in full). */
export function useMonthlyPlan(courseId?: string | null, userId?: string | null) {
  return useQuery({
    queryKey: ['monthly-plan', courseId, userId],
    enabled: !!courseId && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('monthly_installments')
        .select('*')
        .eq('course_id', courseId as string)
        .eq('user_id', userId as string)
        .maybeSingle();
      if (error) return null;
      return (data as MonthlyPlanRow | null) || null;
    },
  });
}

/** Re-renders every `ms` so a countdown stays live (paused while the tab is hidden). */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const id = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [ms]);
  return now;
}

const TONES = {
  ok: { box: 'border-primary/30 bg-primary/5', digit: 'bg-primary/10 text-primary', bar: 'bg-primary' },
  soon: { box: 'border-amber-500/40 bg-amber-500/10', digit: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', bar: 'bg-amber-500' },
  urgent: { box: 'border-destructive/40 bg-destructive/10', digit: 'bg-destructive/15 text-destructive', bar: 'bg-destructive' },
  expired: { box: 'border-destructive/50 bg-destructive/10', digit: 'bg-destructive/15 text-destructive', bar: 'bg-destructive' },
} as const;

interface Props {
  plan: MonthlyPlanRow | null | undefined;
  isRTL?: boolean;
  /** Compact single line for course lists. */
  compact?: boolean;
  className?: string;
}

/**
 * Live countdown to the end of the student's paid month. When it reaches zero the course is
 * paused (the server stops lessons and videos) until the next installment is paid.
 */
export function InstallmentCountdown({ plan, isRTL = true, compact = false, className = '' }: Props) {
  const navigate = useNavigate();
  const now = useNow(compact ? 60_000 : 1000);
  if (!plan || !planIsOngoing(plan)) return null;

  const left = timeLeft(plan.current_period_end, now);
  if (!left) return null;
  const tone = TONES[left.urgency];
  const paid = Number(plan.months_paid || 0);
  const total = Number(plan.total_months || 0);
  const amount = Number(plan.monthly_amount || 0);
  const next = Math.min(paid + 1, total);
  const cur = isRTL ? 'ر.س' : 'SAR';
  const pay = () => navigate(`/checkout/${plan.course_id}`);
  const endLabel = new Date(plan.current_period_end as string).toLocaleString(isRTL ? 'ar-SA' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  if (compact) {
    return (
      <div className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${tone.box} ${className}`} dir={isRTL ? 'rtl' : 'ltr'}>
        <span className="flex items-center gap-1.5 font-medium">
          {left.expired ? <Lock className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
          {left.expired
            ? (isRTL ? `متوقفة: ادفع القسط ${next} من ${total}` : `Paused: pay month ${next} of ${total}`)
            : isRTL
              ? `القسط ${paid}/${total} · باقي ${left.days} يوم ${left.hours} ساعة`
              : `Month ${paid}/${total} · ${left.days}d ${left.hours}h left`}
        </span>
        {(left.expired || left.urgency !== 'ok') && (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); pay(); }}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            {isRTL ? 'ادفع الآن' : 'Pay now'}
          </button>
        )}
      </div>
    );
  }

  const units = [
    { v: left.days, l: isRTL ? 'يوم' : 'days' },
    { v: left.hours, l: isRTL ? 'ساعة' : 'hrs' },
    { v: left.minutes, l: isRTL ? 'دقيقة' : 'min' },
    { v: left.seconds, l: isRTL ? 'ثانية' : 'sec' },
  ];
  const used = periodUsedPercent(plan.current_period_start, plan.current_period_end, now);

  return (
    <div className={`rounded-xl border p-4 ${tone.box} ${className}`} dir={isRTL ? 'rtl' : 'ltr'} role="timer" aria-live="off">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          {left.expired ? <Lock className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
          {left.expired
            ? (isRTL ? 'انتهى الشهر المدفوع' : 'Your paid month has ended')
            : (isRTL ? `القسط ${paid} من ${total} · وصولك ينتهي بعد` : `Month ${paid} of ${total} · access ends in`)}
        </p>
      </div>

      {left.expired ? (
        <p className="text-sm leading-relaxed">
          {isRTL
            ? `الدورة متوقفة الآن. ادفع القسط ${next} من ${total} (${amount.toLocaleString()} ${cur}) لترجع الدروس فوراً.`
            : `The course is paused. Pay month ${next} of ${total} (${amount.toLocaleString()} ${cur}) to unlock it right away.`}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2 text-center">
            {units.map((u) => (
              <div key={u.l} className={`rounded-lg py-2 ${tone.digit}`}>
                <div className="text-xl font-bold tabular-nums leading-none">{String(u.v).padStart(2, '0')}</div>
                <div className="mt-1 text-[11px] opacity-80">{u.l}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10">
            <div className={`h-full ${tone.bar} transition-[width] duration-1000`} style={{ width: `${used}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {isRTL ? `ينتهي ${endLabel}` : `Ends ${endLabel}`}
            {' · '}
            {isRTL ? `القسط التالي ${amount.toLocaleString()} ${cur}` : `Next payment ${amount.toLocaleString()} ${cur}`}
          </p>
        </>
      )}

      <Button
        size="sm"
        variant={left.expired || left.urgency !== 'ok' ? 'default' : 'outline'}
        className="mt-3 w-full"
        onClick={pay}
      >
        <CreditCard className="me-2 h-4 w-4" />
        {isRTL ? `ادفع القسط ${next} من ${total}` : `Pay month ${next} of ${total}`}
      </Button>
    </div>
  );
}
