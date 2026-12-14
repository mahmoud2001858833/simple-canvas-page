import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface PlatformTax {
  id: string;
  name: string;
  name_en?: string;
  rate: number; // percentage 0..100 (e.g. 15 for 15%)
  is_active: boolean;
  description?: string;
  created_at: string;
  updated_at?: string;
}

export interface AppliedTaxItem {
  id: string;
  name: string;
  name_en?: string;
  rate: number;
  amount: number;
}

export interface TaxBreakdown {
  grossAmount: number;
  totalTaxRate: number;
  totalTaxAmount: number;
  netAfterTax: number;
  appliedTaxes: AppliedTaxItem[];
}

export const PLATFORM_TAXES_KEY = 'platform_taxes';
const LOCAL_CACHE_KEY = 'josoor_platform_taxes_cache_v1';

function sanitizeTaxes(raw: unknown): PlatformTax[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => {
      const rateNum = Number(item.rate);
      return {
        id: String(item.id || crypto.randomUUID()),
        name: String(item.name || '').trim(),
        name_en: item.name_en ? String(item.name_en).trim() : undefined,
        rate: Number.isFinite(rateNum) ? Math.max(0, Math.min(100, Math.round(rateNum * 100) / 100)) : 0,
        is_active: item.is_active !== false,
        description: item.description ? String(item.description).trim() : undefined,
        created_at: String(item.created_at || new Date().toISOString()),
        updated_at: item.updated_at ? String(item.updated_at) : undefined,
      };
    })
    .filter((t) => t.name.length > 0);
}

function readLocalCache(): PlatformTax[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    return sanitizeTaxes(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeLocalCache(taxes: PlatformTax[]) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(taxes));
  } catch {
    // ignore storage errors
  }
}

export async function fetchPlatformTaxes(): Promise<PlatformTax[]> {
  // 1. Try direct Supabase read (works for Admins immediately & everyone after RLS migration)
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', PLATFORM_TAXES_KEY)
      .maybeSingle();

    if (!error && data?.value) {
      const parsed = sanitizeTaxes(JSON.parse(data.value));
      writeLocalCache(parsed);
      return parsed;
    }
  } catch {
    // fallback below
  }

  // 2. Fallback to read-only Vercel endpoint (allows teachers/students to read taxes immediately)
  try {
    const resp = await fetch('/api/platform-taxes', { method: 'GET' });
    if (resp.ok) {
      const json = await resp.json();
      if (Array.isArray(json?.taxes)) {
        const parsed = sanitizeTaxes(json.taxes);
        writeLocalCache(parsed);
        return parsed;
      }
    }
  } catch {
    // ignore network/local dev fallback
  }

  return readLocalCache();
}

export async function savePlatformTaxes(taxes: PlatformTax[]): Promise<PlatformTax[]> {
  const cleaned = sanitizeTaxes(taxes);
  const serialized = JSON.stringify(cleaned);

  // Check if key exists, then update or insert (works cleanly with Admin RLS)
  const { data: existing } = await supabase
    .from('platform_settings')
    .select('id')
    .eq('key', PLATFORM_TAXES_KEY)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from('platform_settings')
      .update({ value: serialized, updated_at: new Date().toISOString() })
      .eq('key', PLATFORM_TAXES_KEY);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('platform_settings')
      .insert({
        key: PLATFORM_TAXES_KEY,
        value: serialized,
        updated_at: new Date().toISOString(),
      });
    if (error) throw error;
  }

  writeLocalCache(cleaned);
  return cleaned;
}

export function getActiveTaxes(taxes: PlatformTax[] | undefined | null): PlatformTax[] {
  if (!Array.isArray(taxes)) return [];
  return taxes.filter((t) => t.is_active && t.rate > 0);
}

export function getTotalActiveTaxRate(taxes: PlatformTax[] | undefined | null): number {
  const active = getActiveTaxes(taxes);
  const sum = active.reduce((acc, t) => acc + t.rate, 0);
  return Math.min(100, Math.round(sum * 100) / 100);
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Computes exact before-tax, per-tax deductions, total tax deducted, and net-after-tax amount.
 * Given grossAmount (before tax):
 *   - Each active tax deducts: grossAmount * (tax.rate / 100)
 *   - Total tax deducted = grossAmount * (min(100, sum(rates)) / 100)
 *   - Net after tax = grossAmount - totalTaxAmount
 */
export function calculateTaxBreakdown(
  grossAmount: number,
  taxes: PlatformTax[] | undefined | null
): TaxBreakdown {
  const safeGross = Number.isFinite(grossAmount) ? grossAmount : 0;
  const active = getActiveTaxes(taxes);
  const rawTotalRate = active.reduce((acc, t) => acc + t.rate, 0);
  const cappedTotalRate = Math.min(100, Math.round(rawTotalRate * 100) / 100);

  // If sum of rates exceeds 100%, scale each proportionally so net never goes negative.
  const scale = rawTotalRate > 100 ? 100 / rawTotalRate : 1;

  const appliedTaxes: AppliedTaxItem[] = active.map((t) => {
    const effectiveRate = t.rate * scale;
    return {
      id: t.id,
      name: t.name,
      name_en: t.name_en,
      rate: t.rate,
      amount: roundMoney(safeGross * (effectiveRate / 100)),
    };
  });

  const totalTaxAmount = roundMoney(safeGross * (cappedTotalRate / 100));
  const netAfterTax = roundMoney(safeGross - totalTaxAmount);

  return {
    grossAmount: roundMoney(safeGross),
    totalTaxRate: cappedTotalRate,
    totalTaxAmount,
    netAfterTax,
    appliedTaxes,
  };
}

/**
 * Splits a before-tax gross revenue into instructor share (calculated BEFORE tax)
 * and platform share, with full before-tax, deducted-tax, and after-tax breakdown.
 */
export function calculateOfferTaxSplit(params: {
  grossRevenue: number;
  model: 'percentage' | 'fixed_per_course' | 'hybrid';
  percentageRate?: number;
  fixedAmount?: number;
  taxes: PlatformTax[] | undefined | null;
}) {
  const { grossRevenue, model, percentageRate = 0, fixedAmount = 0, taxes } = params;
  const revenueBreakdown = calculateTaxBreakdown(grossRevenue, taxes);

  let teacherBeforeTax = 0;
  if (model === 'percentage') {
    teacherBeforeTax = roundMoney(grossRevenue * (percentageRate / 100));
  } else if (model === 'fixed_per_course') {
    teacherBeforeTax = roundMoney(fixedAmount);
  } else {
    teacherBeforeTax = roundMoney(fixedAmount + grossRevenue * (percentageRate / 100));
  }

  const teacherBreakdown = calculateTaxBreakdown(teacherBeforeTax, taxes);
  const platformBeforeTax = roundMoney(grossRevenue - teacherBeforeTax);
  const platformBreakdown = calculateTaxBreakdown(platformBeforeTax, taxes);

  return {
    revenue: revenueBreakdown,
    teacher: teacherBreakdown,
    platform: platformBreakdown,
  };
}

export const PLATFORM_TAXES_QUERY_KEY = ['platform-taxes'] as const;

export function usePlatformTaxes() {
  const query = useQuery({
    queryKey: PLATFORM_TAXES_QUERY_KEY,
    queryFn: fetchPlatformTaxes,
    staleTime: 60 * 1000,
  });

  const taxes = query.data || [];
  const activeTaxes = getActiveTaxes(taxes);
  const totalActiveTaxRate = getTotalActiveTaxRate(taxes);

  return {
    ...query,
    taxes,
    activeTaxes,
    totalActiveTaxRate,
  };
}

export function useSavePlatformTaxes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: savePlatformTaxes,
    onSuccess: (updated) => {
      queryClient.setQueryData(PLATFORM_TAXES_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: PLATFORM_TAXES_QUERY_KEY });
    },
  });
}
