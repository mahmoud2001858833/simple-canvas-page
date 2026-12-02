// AlinmaPay helpers shared by the payment functions.
//
// Two facts from the gateway's integration that the old code missed:
//  1. The bank's answer on the receipt (return) URL — and possibly on the notification — comes as
//     one field `data`: base64 of AES-128-ECB ciphertext under the first 16 bytes of the
//     (hex-decoded) merchant key. Only the bank and we know that key, so a `data` that decrypts
//     to JSON came from the bank.
//  2. Status inquiry is not a separate URL: it is the same `pay-request` endpoint with
//     paymentType "10" and the bank's transaction id as `referenceId`.
import { createDecipheriv } from "node:crypto";
import { amountsMatch } from "./paymentRules.ts";

function hexOrText(merchantKey: string): Uint8Array {
  const k = merchantKey.trim();
  if (/^[0-9a-fA-F]+$/.test(k) && k.length >= 32 && k.length % 2 === 0) {
    const bytes = new Uint8Array(k.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(k.slice(i * 2, i * 2 + 2), 16);
    return bytes;
  }
  return new TextEncoder().encode(k);
}

/** First 16 bytes of the merchant key (AES-128), as the known integrations use it. */
export function merchantKeyBytes(merchantKey: string): Uint8Array {
  return hexOrText(merchantKey).slice(0, 16);
}

function base64ToBytes(value: string): Uint8Array | null {
  try {
    let s = decodeURIComponent(value.trim()).replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/**
 * Decrypts the bank's `data` field. Returns null when it is not genuine bank data.
 * The bank's docs say "AES with the merchant key (hex)" without naming the mode, so the known
 * readings are tried: AES-256 with the whole 32-byte key, and AES-128 with its first 16 bytes,
 * each in ECB and in CBC with a zero IV. Only a result that parses as a JSON object is accepted.
 */
export function decryptAlinmaData(data: unknown, merchantKey: string): Record<string, unknown> | null {
  if (typeof data !== "string" || data.length < 16 || !merchantKey) return null;
  const cipher = base64ToBytes(data);
  if (!cipher || cipher.length === 0 || cipher.length % 16 !== 0) return null;
  const full = hexOrText(merchantKey);
  const tries: [string, Uint8Array, Uint8Array | null][] = [];
  if (full.length >= 32) tries.push(["aes-256-ecb", full.slice(0, 32), null]);
  if (full.length >= 16) tries.push(["aes-128-ecb", full.slice(0, 16), null]);
  if (full.length >= 32) tries.push(["aes-256-cbc", full.slice(0, 32), new Uint8Array(16)]);
  if (full.length >= 16) tries.push(["aes-128-cbc", full.slice(0, 16), new Uint8Array(16)]);
  for (const [algo, key, iv] of tries) {
    try {
      const decipher = createDecipheriv(algo, key, iv);
      const plain = new TextDecoder("utf-8", { fatal: true }).decode(
        new Uint8Array([...decipher.update(cipher), ...decipher.final()]),
      );
      const start = plain.indexOf("{");
      const parsed = JSON.parse(start > 0 ? plain.slice(start) : plain);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch { /* try the next reading */ }
  }
  return null;
}

/** Picks a field by any casing, also looking inside the usual nested objects. */
export function pick(obj: Record<string, unknown>, ...keys: string[]): string {
  const sources: Record<string, unknown>[] = [obj];
  for (const nested of ["order", "orderDetails", "amountDetails", "transaction", "result"]) {
    const v = obj[nested];
    if (v && typeof v === "object" && !Array.isArray(v)) sources.push(v as Record<string, unknown>);
  }
  // Keys are tried in the order given (first = most authoritative), in any casing.
  for (const key of keys.map((k) => k.toLowerCase())) {
    for (const src of sources) {
      for (const k of Object.keys(src)) {
        if (k.toLowerCase() !== key) continue;
        const v = src[k];
        if (v !== undefined && v !== null && typeof v !== "object" && String(v).trim() !== "") {
          return String(v).trim();
        }
      }
    }
  }
  return "";
}

export type BankVerdict = {
  status: "paid" | "failed" | "unknown";
  description: string;
  orderId: string;
  transactionId: string;
  amount: string;
  responseCode: string;
  result: string;
};

const BANK_FAILURE = new Set(["FAILURE", "FAILED", "UNSUCCESSFUL", "DECLINED", "CANCELED", "CANCELLED", "TIMEOUT", "REJECTED", "VOIDED"]);
const BANK_SUCCESS = new Set(["SUCCESS", "SUCCESSFUL", "PAID", "CAPTURED", "APPROVED", "TRANSACTION APPROVED", "TRANSACTION SUCCESSFUL"]);

/**
 * Reads a bank message (decrypted receipt / notification, or an inquiry answer) for one payment.
 * "paid" needs: success result, response code 000, the same order id or bank transaction id as
 * this payment, and the same amount. A clear decline is "failed"; anything else "unknown".
 */
export function readBankMessage(
  msg: Record<string, unknown>,
  payment: { transaction_id?: string | null; tabby_payment_id?: string | null; amount: unknown },
): BankVerdict {
  const result = pick(msg, "result", "status", "transStatus", "paymentStatus", "message", "responseDescription").toUpperCase();
  const responseCode = pick(msg, "responseCode", "response_code", "respCode");
  const orderId = pick(msg, "orderId", "trackId", "merchantOrderId");
  const transactionId = pick(msg, "transactionId", "tranId", "paymentId", "referenceId");
  const amount = pick(msg, "amount", "originalAmount", "transactionAmount");
  const description = pick(msg, "responseDescription", "reason", "message") || result || responseCode;
  const base = { orderId, transactionId, amount, responseCode, result };

  const sameOrder = !!orderId && !!payment.transaction_id && orderId === String(payment.transaction_id);
  const sameTxn = !!transactionId && !!payment.tabby_payment_id && transactionId === String(payment.tabby_payment_id);
  if (!sameOrder && !sameTxn) {
    return { status: "unknown", description: "Bank message is for another payment", ...base };
  }

  // Only an explicit decline closes a payment as failed; odd codes (e.g. a rejected inquiry)
  // leave it open rather than failing a payment the bank may have taken.
  if (BANK_FAILURE.has(result)) {
    return { status: "failed", description: description || "Declined by bank", ...base };
  }
  // "000" in the response-code table; the docs' decrypted-receipt sample shows "00".
  if (BANK_SUCCESS.has(result) && (responseCode === "000" || responseCode === "00")) {
    if (!amountsMatch(amount, payment.amount)) {
      return { status: "unknown", description: `Bank success but amount ${amount || "missing"} differs`, ...base };
    }
    return { status: "paid", description: description || "Payment successful", ...base };
  }
  return { status: "unknown", description: description || "No conclusive bank status", ...base };
}

/**
 * Asks the bank for the status of one payment (pay-request with paymentType "10").
 * Returns the parsed answer (for logging) and our reading of it.
 */
export async function inquireAlinma(input: {
  baseUrl: string;
  terminalId: string;
  password: string;
  merchantKey: string;
  merchantIp: string;
  orderId: string;
  bankTransactionId: string | null;
  amount: unknown;
  payment: { transaction_id?: string | null; tabby_payment_id?: string | null; amount: unknown };
  fetchImpl?: typeof fetch;
}): Promise<{ verdict: BankVerdict; httpStatus: number; raw: unknown }> {
  const amount = Number(input.amount).toFixed(2);
  const sigInput = `${input.orderId}|${input.terminalId}|${input.password}|${input.merchantKey}|${amount}|SAR`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sigInput));
  const signature = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");

  const base: Record<string, unknown> = {
    terminalId: input.terminalId,
    password: input.password,
    signature,
    paymentType: "10",
    amount,
    currency: "SAR",
    order: { orderId: input.orderId },
    customer: { billingAddressCountry: "SA" },
    merchantIp: input.merchantIp,
  };
  const ref = input.bankTransactionId ? { referenceId: input.bankTransactionId } : {};
  const txn = input.bankTransactionId ? { transactionId: input.bankTransactionId } : {};
  // The bank has not published the inquiry format; these are the known shapes, tried in order
  // until one gets a JSON answer. Each attempt is returned for the audit log.
  const variants: [string, Record<string, unknown>][] = [
    ["reference", { ...base, ...ref }],
    ["reference_numeric_type", { ...base, ...ref, paymentType: 10 }],
    ["transaction_id", { ...base, ...txn }],
    ["reference_and_transaction_id", { ...base, ...ref, ...txn }],
    ["like_purchase", {
      ...base, ...ref, ...txn,
      paymentType: 10,
      country: "SA",
      customerIp: input.merchantIp,
      customer: { cardHolderName: "Josoor Student", customerEmail: "", billingAddressStreet: "", billingAddressCountry: "SA" },
    }],
  ];

  const empty: BankVerdict = { status: "unknown", description: "", orderId: "", transactionId: "", amount: "", responseCode: "", result: "" };
  const attempts: Record<string, unknown>[] = [];
  let lastStatus = 0;
  for (const [name, body] of variants) {
    try {
      const resp = await (input.fetchImpl || fetch)(`${input.baseUrl}/Transactions/v2/payments/pay-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      lastStatus = resp.status;
      const text = await resp.text();
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(text);
      } catch { /* not JSON */ }
      if (!parsed || typeof parsed !== "object") {
        attempts.push({ variant: name, http: resp.status, page: describeHtml(text) });
        continue;
      }
      attempts.push({ variant: name, http: resp.status, json: true });
      // The answer is about the original purchase; an echo of the inquiry itself proves nothing.
      const msg = parsed as Record<string, unknown>;
      const verdict = readBankMessage(msg, input.payment);
      const answeredType = pick(msg, "paymentType");
      const raw = { variant: name, answer: msg, attempts };
      if (verdict.status === "paid" && answeredType && !["1", "5", "15"].includes(answeredType)) {
        return { verdict: { ...verdict, status: "unknown", description: `Inquiry answered with paymentType ${answeredType}` }, httpStatus: resp.status, raw };
      }
      return { verdict, httpStatus: resp.status, raw };
    } catch (e) {
      attempts.push({ variant: name, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { verdict: { ...empty, description: `No JSON answer from bank (HTTP ${lastStatus})` }, httpStatus: lastStatus, raw: { attempts } };
}

/** Title and readable text of an HTML error page (scripts and styles removed). */
export function describeHtml(text: string): string {
  const title = (text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  const body = text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${title ? `[${title}] ` : ""}${body}`.slice(0, 700);
}

/** Drops credentials and caps the size before a bank message is stored in the audit log. */
export function safeForLog(value: unknown): unknown {
  const SECRET = new Set(["password", "terminalpassword", "signature", "merchantkey", "secret"]);
  const clean = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([k]) => !SECRET.has(k.toLowerCase()))
          .map(([k, x]) => [k, clean(x)]),
      );
    }
    return typeof v === "string" && v.length > 1000 ? `${v.slice(0, 1000)}…` : v;
  };
  return clean(value ?? null);
}
