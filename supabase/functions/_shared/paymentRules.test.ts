import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  amountsMatch,
  decideGatewaySuccess,
  isAllowedBundleMonths,
  isAllowedInstallmentPercent,
  monthlyInstallmentAmount,
  priceCustomBundle,
  sanitizeCardholderName,
} from "./paymentRules.ts";
import { canWatchLesson, effectivePaidPercentage, unlockedChapterIds } from "./lessonAccess.ts";
import * as client from "../../../src/lib/installmentAccess.ts";

Deno.test("installments: only the checkout's 33 / 66 / 100", () => {
  for (const p of [33, 66, 100]) assert(isAllowedInstallmentPercent(p));
  for (const p of [0, 1, 10, 50, 99, 101, NaN]) assert(!isAllowedInstallmentPercent(p));
});

Deno.test("bundle months: 2..4 only", () => {
  for (const m of [2, 3, 4]) assert(isAllowedBundleMonths(m));
  for (const m of [0, 1, 5, 12, 100]) assert(!isAllowedBundleMonths(m));
});

Deno.test("custom bundle price matches the build-your-bundle page", () => {
  // 4 courses x 66 = 264, 25% off = 66 -> 198
  assertEquals(priceCustomBundle([66, 66, 66, 66], { min_courses: 4, discount_percentage: 25 }), {
    original: 264, discount: 66, total: 198, discountPercent: 25,
  });
  // below the minimum: no discount
  assertEquals(priceCustomBundle([66, 50], { min_courses: 4, discount_percentage: 25 }).total, 116);
  // decimals round like the page
  assertEquals(priceCustomBundle([99.5, 99.5, 99.5, 99.5], { min_courses: 4, discount_percentage: 25 }).total, 298.5);
  assertEquals(monthlyInstallmentAmount(198, 4), 50);
  assertEquals(monthlyInstallmentAmount(200, 3), 67);
});

Deno.test("amounts must match to the halala", () => {
  assert(amountsMatch("66.00", 66));
  assert(!amountsMatch("1.00", 66));
  assert(!amountsMatch("0", 0));
  assert(!amountsMatch(undefined, 66));
});

Deno.test("gateway success needs signature + amount + reference", () => {
  assertEquals(decideGatewaySuccess({ signatureVerified: true, amountOk: true, referenceOk: true }).decision, "paid");
  assertEquals(decideGatewaySuccess({ signatureVerified: false, amountOk: true, referenceOk: true }).decision, "review");
  assertEquals(decideGatewaySuccess({ signatureVerified: true, amountOk: false, referenceOk: true }).reason, "amount_mismatch");
  assertEquals(decideGatewaySuccess({ signatureVerified: true, amountOk: true, referenceOk: false }).reason, "reference_mismatch");
});

Deno.test("card-holder name is always plain Latin words", () => {
  assertEquals(sanitizeCardholderName("Mahmoud Jaw", "x@y.com"), "Mahmoud Jaw");
  assertEquals(sanitizeCardholderName("محمد أحمد", "ahmad.saleh@gmail.com"), "Ahmad Saleh");
  assertEquals(sanitizeCardholderName("محمد 2", "m@gmail.com"), "Josoor Student");
  assertEquals(sanitizeCardholderName("سارة", "sara99@gmail.com"), "Sara Student");
  assertEquals(sanitizeCardholderName("José O'Neil-Smith", ""), "Jose Neil Smith");
  assertEquals(sanitizeCardholderName("", ""), "Josoor Student");
  for (const n of ["a.b", "1234", "  ", "-_-", "علي"]) {
    assert(/^[A-Z][a-z]+( [A-Z][a-z]+)+$/.test(sanitizeCardholderName(n, "")), n);
  }
});

// ---- lesson access mirrors the lesson page ----
const chapters = [
  { id: "c1", sort_order: 1 },
  { id: "c2", sort_order: 2 },
  { id: "c3", sort_order: 3 },
  { id: "free", sort_order: 0 },
];
const lessons = [
  { id: "p", chapter_id: "free", is_preview: true },
  { id: "a1", chapter_id: "c1" }, { id: "a2", chapter_id: "c1" },
  { id: "b1", chapter_id: "c2" }, { id: "b2", chapter_id: "c2" },
  { id: "c31", chapter_id: "c3" }, { id: "c32", chapter_id: "c3" },
  { id: "loose", chapter_id: null },
];

Deno.test("server chapter unlock == client chapter unlock", () => {
  for (const pct of [0, 1, 33, 50, 66, 99, 100]) {
    for (const legacy of [null, 1, 2]) {
      assertEquals(
        [...unlockedChapterIds(pct, chapters, lessons, legacy)].sort(),
        [...client.unlockedChapterIds(pct, chapters, lessons, legacy)].sort(),
        `pct=${pct} legacy=${legacy}`,
      );
    }
    assertEquals(
      effectivePaidPercentage(pct, [{ installment_plan: { new_paid_percentage: 33 } }]),
      client.effectivePaidPercentage(pct, [{ installment_plan: { new_paid_percentage: 33 } }]),
    );
  }
});

Deno.test("a 33% student watches chapter 1 only", () => {
  const enrollment = { status: "active", paid_percentage: 33 };
  const paidPayments = [{ installment_plan: { new_paid_percentage: 33 } }];
  const can = (id: string) =>
    canWatchLesson({ lesson: lessons.find((l) => l.id === id)!, enrollment, paidPayments, chapters, lessons });
  assert(can("a1"));
  assert(!can("b1"));
  assert(!can("c31"));
  assert(can("p"));
  assert(can("loose"));
});

Deno.test("full payment / legacy full payment / bundle watch everything", () => {
  const all = (enrollment: { status: string; paid_percentage: number }, paidPayments: { installment_plan: Record<string, unknown> | null }[]) =>
    lessons.every((lesson) => canWatchLesson({ lesson, enrollment, paidPayments, chapters, lessons }));
  assert(all({ status: "active", paid_percentage: 100 }, []));
  assert(all({ status: "active", paid_percentage: 0 }, [{ installment_plan: null }])); // old full payment
  assert(all({ status: "active", paid_percentage: 66 }, [{ installment_plan: { new_paid_percentage: 100 } }])); // monthly
});

Deno.test("inactive enrollment unlocks nothing paid", () => {
  const can = canWatchLesson({
    lesson: lessons[1], enrollment: { status: "refunded", paid_percentage: 100 }, paidPayments: [], chapters, lessons,
  });
  assert(!can);
});
