import { assert, assertEquals } from "jsr:@std/assert@1";
import { createCipheriv } from "node:crypto";
import { decryptAlinmaData, inquireAlinma, merchantKeyBytes, readBankMessage, safeForLog } from "./alinmaGateway.ts";

const KEY = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"; // 64 hex chars
const payment = { transaction_id: "6217212396532", tabby_payment_id: "2633616947854715562", amount: 1 };

function bankEncrypt(obj: unknown, key = KEY): string {
  const c = createCipheriv("aes-128-ecb", merchantKeyBytes(key), null);
  const out = new Uint8Array([...c.update(new TextEncoder().encode(JSON.stringify(obj))), ...c.final()]);
  return btoa(String.fromCharCode(...out));
}

const success = {
  transactionId: "2633616947854715562",
  orderId: "6217212396532",
  amount: "1.00",
  currency: "SAR",
  result: "SUCCESS",
  responseCode: "000",
  paymentType: "1",
};

Deno.test("receipt data from the bank decrypts", () => {
  assertEquals(decryptAlinmaData(bankEncrypt(success), KEY), success);
  // URL-mangled base64 (spaces for +) still decrypts
  assertEquals(decryptAlinmaData(bankEncrypt(success).replace(/\+/g, " "), KEY), success);
});

Deno.test("forged or foreign data does not decrypt", () => {
  assertEquals(decryptAlinmaData(bankEncrypt(success, "ffeeddccbbaa99887766554433221100"), KEY), null);
  assertEquals(decryptAlinmaData(btoa("x".repeat(32)), KEY), null);
  assertEquals(decryptAlinmaData("not base64 at all !!", KEY), null);
  assertEquals(decryptAlinmaData(bankEncrypt(success), ""), null);
  assertEquals(decryptAlinmaData(undefined, KEY), null);
});

Deno.test("bank success for this payment and amount = paid", () => {
  assertEquals(readBankMessage(success, payment).status, "paid");
  // nested shape
  assertEquals(
    readBankMessage({ result: "SUCCESS", responseCode: "000", orderDetails: { orderId: "6217212396532" }, amountDetails: { amount: "1.00" } }, payment).status,
    "paid",
  );
});

Deno.test("bank success that does not prove this payment is not paid", () => {
  assertEquals(readBankMessage({ ...success, orderId: "1", transactionId: "2" }, payment).status, "unknown"); // other payment
  assertEquals(readBankMessage({ ...success, amount: "0.01" }, payment).status, "unknown"); // other amount
  assertEquals(readBankMessage({ ...success, amount: undefined }, payment).status, "unknown"); // no amount
  assertEquals(readBankMessage({ ...success, responseCode: "001" }, payment).status, "unknown"); // still processing
  assertEquals(readBankMessage({ ...success, result: "" }, payment).status, "unknown");
});

Deno.test("only an explicit decline is failed", () => {
  assertEquals(readBankMessage({ ...success, result: "FAILURE", responseCode: "226" }, payment).status, "failed");
  assertEquals(readBankMessage({ ...success, result: "", responseCode: "612" }, payment).status, "unknown");
});

Deno.test("inquiry uses pay-request with paymentType 10 and the bank reference", async () => {
  let sentUrl = "";
  let sent: Record<string, unknown> = {};
  const fakeFetch = (answer: unknown) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      sentUrl = String(url);
      sent = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(answer), { status: 200 });
    }) as typeof fetch;

  const base = {
    baseUrl: "https://pg.alinmapay.com.sa",
    terminalId: "T1",
    password: "P1",
    merchantKey: KEY,
    merchantIp: "212.118.0.1",
    orderId: payment.transaction_id,
    bankTransactionId: payment.tabby_payment_id,
    amount: 1,
    payment,
  };

  const paid = await inquireAlinma({ ...base, fetchImpl: fakeFetch(success) });
  assertEquals(sentUrl, "https://pg.alinmapay.com.sa/Transactions/v2/payments/pay-request");
  assertEquals(sent.paymentType, "10");
  assertEquals(sent.referenceId, payment.tabby_payment_id);
  assertEquals((sent.order as Record<string, unknown>).orderId, payment.transaction_id);
  assertEquals(sent.amount, "1.00");
  assert(/^[0-9a-f]{64}$/.test(String(sent.signature)));
  assertEquals(paid.verdict.status, "paid");

  // An answer that only echoes the inquiry (paymentType 10) is not proof of payment.
  const echo = await inquireAlinma({ ...base, fetchImpl: fakeFetch({ ...success, paymentType: "10" }) });
  assertEquals(echo.verdict.status, "unknown");

  const declined = await inquireAlinma({ ...base, fetchImpl: fakeFetch({ ...success, result: "FAILURE", responseCode: "226" }) });
  assertEquals(declined.verdict.status, "failed");

  const down = await inquireAlinma({ ...base, fetchImpl: (async () => { throw new Error("offline"); }) as typeof fetch });
  assertEquals(down.verdict.status, "unknown");
});

Deno.test("audit log copy drops credentials", () => {
  const cleaned = safeForLog({ terminalId: "T1", password: "P1", signature: "abc", nested: { Password: "x", ok: 1 } }) as Record<string, unknown>;
  assertEquals(cleaned, { terminalId: "T1", nested: { ok: 1 } });
});

Deno.test("inquiry falls through HTML error pages to the shape the bank accepts", async () => {
  const bodies: Record<string, unknown>[] = [];
  const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body));
    bodies.push(b);
    if (b.paymentType === "10") {
      return new Response("<html><head><title>Alinma Pay Error</title><script>x()</script></head><body><p>Invalid request</p></body></html>", { status: 200 });
    }
    return new Response(JSON.stringify(success), { status: 200 });
  }) as typeof fetch;
  const r = await inquireAlinma({
    baseUrl: "https://pg.alinmapay.com.sa", terminalId: "T1", password: "P1", merchantKey: KEY, merchantIp: "1.1.1.1",
    orderId: payment.transaction_id, bankTransactionId: payment.tabby_payment_id, amount: 1, payment, fetchImpl,
  });
  assertEquals(r.verdict.status, "paid");
  assertEquals(bodies.length, 2);
  const raw = r.raw as { variant: string; attempts: { page?: string }[] };
  assertEquals(raw.variant, "reference_numeric_type");
  assertEquals(raw.attempts[0].page, "[Alinma Pay Error] Alinma Pay Error Invalid request");
});

Deno.test("receipt encrypted with the whole 32-byte key (AES-256) also decrypts", () => {
  const full = new Uint8Array(KEY.match(/../g)!.map((h) => parseInt(h, 16)));
  for (const [algo, key, iv] of [["aes-256-ecb", full, null], ["aes-256-cbc", full, new Uint8Array(16)], ["aes-128-cbc", full.slice(0, 16), new Uint8Array(16)]] as const) {
    const c = createCipheriv(algo, key, iv);
    const out = new Uint8Array([...c.update(new TextEncoder().encode(JSON.stringify(success))), ...c.final()]);
    assertEquals(decryptAlinmaData(btoa(String.fromCharCode(...out)), KEY), success, algo);
  }
  // URL-encoded data still decrypts
  assertEquals(decryptAlinmaData(encodeURIComponent(bankEncrypt(success)), KEY), success);
});

Deno.test("the docs' receipt sample shape (status + responseCode 00) is read", () => {
  const sample = { transactionId: payment.tabby_payment_id, status: "SUCCESS", amount: "1.00", responseCode: "00", message: "Transaction Approved" };
  assertEquals(readBankMessage(sample, payment).status, "paid");
  assertEquals(readBankMessage({ ...sample, status: "FAILURE", responseCode: "226" }, payment).status, "failed");
});
