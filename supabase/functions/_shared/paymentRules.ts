// Pure payment rules shared by the payment edge functions (and covered by paymentRules.test.ts).
// Nothing here talks to the network or the database.

/** Installment shares a course can be bought in (matches the checkout page). */
export const ALLOWED_INSTALLMENT_PERCENTS = [33, 66, 100] as const;

export function isAllowedInstallmentPercent(p: number): boolean {
  return (ALLOWED_INSTALLMENT_PERCENTS as readonly number[]).includes(Number(p));
}

/** Monthly plans offered for bundles. */
export const BUNDLE_MONTH_OPTIONS = [2, 3, 4] as const;

export function isAllowedBundleMonths(m: number): boolean {
  return (BUNDLE_MONTH_OPTIONS as readonly number[]).includes(Number(m));
}

export function amountsMatch(a: unknown, b: unknown): boolean {
  const x = Number(a);
  const y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && x > 0 && Math.abs(x - y) < 0.01;
}

export interface CustomBundleSettings {
  min_courses?: number;
  discount_percentage?: number;
  is_enabled?: boolean;
}

/**
 * Price of a student-built bundle, computed exactly like the "build your bundle" page:
 * the discount applies once at least `min_courses` courses are picked.
 */
export function priceCustomBundle(
  coursePrices: number[],
  settings: CustomBundleSettings | null | undefined,
): { original: number; discount: number; total: number; discountPercent: number } {
  const minCourses = Number(settings?.min_courses) || 4;
  const rate = Number(settings?.discount_percentage) || 25;
  const original = Math.round(coursePrices.reduce((s, p) => s + (Number(p) || 0), 0) * 100) / 100;
  const qualified = coursePrices.length >= minCourses;
  const discount = qualified ? Math.round(original * (rate / 100) * 100) / 100 : 0;
  const total = Math.max(0, Math.round((original - discount) * 100) / 100);
  return { original, discount, total, discountPercent: qualified ? rate : 0 };
}

/** First (and every) monthly payment of a plan, rounded up like the checkout page. */
export function monthlyInstallmentAmount(total: number, months: number): number {
  return Math.ceil(Number(total) / Math.max(1, Number(months)));
}

/**
 * The bank rejects card-holder names that are not plain Latin words (error 620).
 * Arabic names and stray digits/symbols are dropped; if fewer than two usable words
 * remain we fall back to the e-mail prefix, then to a neutral name.
 */
export function sanitizeCardholderName(fullName: unknown, email: unknown): string {
  const words = (v: unknown) =>
    String(v || "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^A-Za-z]+/)
      .filter((w) => w.length >= 2);
  const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

  const fromName = words(fullName);
  if (fromName.length >= 2) return fromName.slice(0, 3).map(title).join(" ").slice(0, 50);

  const fromEmail = words(String(email || "").split("@")[0]);
  if (fromEmail.length >= 2) return fromEmail.slice(0, 2).map(title).join(" ").slice(0, 50);
  const single = fromName[0] || fromEmail[0];
  if (single) return `${title(single)} Student`.slice(0, 50);
  return "Josoor Student";
}

export type GatewayDecision = "paid" | "review";

/**
 * A gateway "success" only activates a course when it is proven: the bank's signature
 * verifies, the amount is the payment's amount and the bank's reference is this payment.
 * Anything else goes to an admin instead of being activated or thrown away.
 */
export function decideGatewaySuccess(proof: {
  signatureVerified: boolean;
  amountOk: boolean;
  referenceOk: boolean;
}): { decision: GatewayDecision; reason: string | null } {
  if (!proof.signatureVerified) return { decision: "review", reason: "unsigned_success" };
  if (!proof.amountOk) return { decision: "review", reason: "amount_mismatch" };
  if (!proof.referenceOk) return { decision: "review", reason: "reference_mismatch" };
  return { decision: "paid", reason: null };
}
