import { describe, expect, it } from 'vitest';
import { daysOverdue, periodUsedPercent, planIsOngoing, planState, remainingAmount, timeLeft } from './installmentTimer';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const H = 3_600_000;

describe('timeLeft', () => {
  it('splits the remaining time and grades urgency', () => {
    const t = timeLeft(new Date(NOW + 2 * 24 * H + 3 * H + 61_000), NOW)!;
    expect([t.days, t.hours, t.minutes, t.seconds]).toEqual([2, 3, 1, 1]);
    expect(t.urgency).toBe('soon');
    expect(timeLeft(new Date(NOW + 10 * 24 * H), NOW)!.urgency).toBe('ok');
    expect(timeLeft(new Date(NOW + 5 * H), NOW)!.urgency).toBe('urgent');
    const done = timeLeft(new Date(NOW - 1000), NOW)!;
    expect(done.expired).toBe(true);
    expect(done.totalMs).toBe(0);
    expect(timeLeft(null, NOW)).toBeNull();
    expect(timeLeft('nonsense', NOW)).toBeNull();
  });
});

describe('plans', () => {
  const base = { status: 'active', total_months: 3, months_paid: 1, monthly_amount: 67, total_amount: 199 };
  it('classifies plans for the admin', () => {
    expect(planState({ ...base, current_period_end: new Date(NOW + 10 * 24 * H).toISOString() }, NOW)).toBe('active');
    expect(planState({ ...base, current_period_end: new Date(NOW + 2 * 24 * H).toISOString() }, NOW)).toBe('due_soon');
    expect(planState({ ...base, current_period_end: new Date(NOW - H).toISOString() }, NOW)).toBe('expired');
    expect(planState({ ...base, status: 'completed', months_paid: 3, current_period_end: null }, NOW)).toBe('completed');
    expect(planIsOngoing({ ...base, current_period_end: null })).toBe(false);
  });
  it('computes overdue days, period use and what is left to pay', () => {
    expect(daysOverdue(new Date(NOW - 50 * H).toISOString(), NOW)).toBe(2);
    expect(daysOverdue(new Date(NOW + H).toISOString(), NOW)).toBe(0);
    expect(periodUsedPercent(new Date(NOW - 10 * H).toISOString(), new Date(NOW + 10 * H).toISOString(), NOW)).toBe(50);
    expect(remainingAmount(base)).toBe(132);
    expect(remainingAmount({ ...base, months_paid: 3 })).toBe(0);
  });
});
