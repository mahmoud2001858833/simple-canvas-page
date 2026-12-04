// Countdown maths for monthly installments (monthly_installments.current_period_end).

export type Urgency = 'ok' | 'soon' | 'urgent' | 'expired';

export interface TimeLeft {
  expired: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  urgency: Urgency;
}

export interface MonthlyPlanLike {
  status?: string | null;
  total_months?: number | null;
  months_paid?: number | null;
  monthly_amount?: number | string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
}

const DAY = 86_400_000;

export function timeLeft(end: string | Date | null | undefined, now: number = Date.now()): TimeLeft | null {
  if (!end) return null;
  const endMs = new Date(end).getTime();
  if (Number.isNaN(endMs)) return null;
  const totalMs = Math.max(0, endMs - now);
  const expired = endMs <= now;
  const s = Math.floor(totalMs / 1000);
  return {
    expired,
    totalMs,
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
    urgency: expired ? 'expired' : totalMs <= DAY ? 'urgent' : totalMs <= 3 * DAY ? 'soon' : 'ok',
  };
}

/** Share (0–100) of the current paid month already used. */
export function periodUsedPercent(start: string | null | undefined, end: string | null | undefined, now: number = Date.now()): number {
  if (!start || !end) return 0;
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!(b > a)) return 100;
  return Math.min(100, Math.max(0, ((now - a) / (b - a)) * 100));
}

/** Whether the plan still has unpaid months (completed plans give permanent access). */
export function planIsOngoing(plan: MonthlyPlanLike | null | undefined): boolean {
  if (!plan || plan.status === 'completed') return false;
  return Number(plan.months_paid || 0) < Number(plan.total_months || 0) && !!plan.current_period_end;
}

/** Admin tracking bucket for a plan. */
export type PlanState = 'completed' | 'expired' | 'due_soon' | 'active';

export function planState(plan: MonthlyPlanLike, now: number = Date.now()): PlanState {
  if (!planIsOngoing(plan)) return 'completed';
  const left = timeLeft(plan.current_period_end, now);
  if (!left || left.expired) return 'expired';
  if (left.totalMs <= 3 * DAY) return 'due_soon';
  return 'active';
}

/** Whole days since the paid month ended (0 if not ended). */
export function daysOverdue(end: string | null | undefined, now: number = Date.now()): number {
  if (!end) return 0;
  const ms = now - new Date(end).getTime();
  return ms > 0 ? Math.floor(ms / DAY) : 0;
}

export function remainingAmount(plan: MonthlyPlanLike & { total_amount?: number | string | null }): number {
  const total = Number(plan.total_amount || 0);
  const paid = Number(plan.monthly_amount || 0) * Number(plan.months_paid || 0);
  return Math.max(0, Math.round((total - paid) * 100) / 100);
}
