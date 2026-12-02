import { assertEquals } from "jsr:@std/assert@1";
import { Buffer } from "node:buffer";
(globalThis as any).Buffer = Buffer;
const { buildSuccessRedirect, default: handler } = await import("../../../api/payment-return.ts");

const q = { payment_id: "9c5d2d3e-aaa8-46ae-9e46-c7cc58205940", course_id: "c1", order_id: "6217212396532" };

Deno.test("GET with data appended normally", () => {
  const loc = buildSuccessRedirect({ ...q, data: "AB+c/==", termId: "TER1" }, {});
  const u = new URL(loc, "https://x");
  assertEquals(u.pathname, "/payment/success");
  assertEquals(u.searchParams.get("payment_id"), q.payment_id);
  assertEquals(u.searchParams.get("data"), "AB+c/==");
  assertEquals(u.searchParams.get("termId"), "TER1");
});

Deno.test("bank appended a second '?'", () => {
  const u = new URL(buildSuccessRedirect({ ...q, order_id: "6217212396532?data=XYZ==&termId=TER1" }, {}), "https://x");
  assertEquals(u.searchParams.get("order_id"), "6217212396532");
  assertEquals(u.searchParams.get("data"), "XYZ==");
  assertEquals(u.searchParams.get("termId"), "TER1");
});

Deno.test("POST form body is carried into the URL, never off-site", async () => {
  let status = 0; const headers: Record<string, string> = {};
  const res = { statusCode: 0, setHeader: (k: string, v: string) => { headers[k] = v; }, end: () => { status = res.statusCode; }, status: (s: number) => ({ end: () => { status = s; } }) };
  await handler({ method: "POST", query: q, body: "data=AB%2Bc%2F%3D%3D&termId=TER1&evil%20key=1" }, res);
  assertEquals(status, 303);
  const u = new URL(headers.Location, "https://x");
  assertEquals(u.origin, "https://x");
  assertEquals(u.searchParams.get("data"), "AB+c/==");
  assertEquals(u.searchParams.get("evil key"), null);
  assertEquals(u.searchParams.get("payment_id"), q.payment_id);
});
