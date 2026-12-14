import { describe, it, expect } from 'vitest';
import {
  calculateTaxBreakdown,
  calculateOfferTaxSplit,
  getTotalActiveTaxRate,
  type PlatformTax,
} from './taxService';

const sampleTaxes: PlatformTax[] = [
  { id: '1', name: 'ضريبة القيمة المضافة', rate: 15, is_active: true, created_at: '2026-01-01T00:00:00Z' },
  { id: '2', name: 'رسوم بوابة الدفع', rate: 2.5, is_active: true, created_at: '2026-01-01T00:00:00Z' },
  { id: '3', name: 'ضريبة معطلة', rate: 10, is_active: false, created_at: '2026-01-01T00:00:00Z' },
];

describe('taxService', () => {
  it('sums only active taxes', () => {
    expect(getTotalActiveTaxRate(sampleTaxes)).toBe(17.5);
    expect(getTotalActiveTaxRate([])).toBe(0);
  });

  it('computes itemized before-tax, deducted tax, and net-after-tax accurately', () => {
    const res = calculateTaxBreakdown(200, sampleTaxes);
    expect(res.grossAmount).toBe(200);
    expect(res.totalTaxRate).toBe(17.5);
    expect(res.totalTaxAmount).toBe(35);
    expect(res.netAfterTax).toBe(165);
    expect(res.appliedTaxes).toHaveLength(2);
    expect(res.appliedTaxes[0].amount).toBe(30);
    expect(res.appliedTaxes[1].amount).toBe(5);
  });

  it('preserves accounting identity on before-tax percentage offer split', () => {
    const split = calculateOfferTaxSplit({
      grossRevenue: 1000,
      model: 'percentage',
      percentageRate: 70,
      taxes: sampleTaxes,
    });

    // Teacher offer calculated before tax: 70% of 1000 = 700
    expect(split.teacher.grossAmount).toBe(700);
    expect(split.platform.grossAmount).toBe(300);

    // Accounting identity: teacherNet + platformNet + totalTax === grossRevenue
    const sumAfter = split.teacher.netAfterTax + split.platform.netAfterTax + split.revenue.totalTaxAmount;
    expect(Math.round(sumAfter * 100) / 100).toBe(1000);
  });
});
