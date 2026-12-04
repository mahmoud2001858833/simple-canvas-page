// Verifies an AlinmaPay transaction directly with the gateway (status inquiry)
// and closes the local payment record as paid / failed.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { amountsMatch } from "../_shared/paymentRules.ts";
import { notifyAdminsOfReview } from "../_shared/notifyReview.ts";
import { decryptAlinmaData, inquireAlinma, readBankMessage, safeForLog } from "../_shared/alinmaGateway.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const BASE = (Deno.env.get("ALINMA_API_URL") || "https://pg.alinmapay.com.sa").trim().replace(/\/+$/, "");

const FAILURE_CODES = new Set([
  "201", "202", "205", "209", "218", "220", "223", "225", "259",
  "301", "304", "401", "402", "403", "501", "502", "503", "504", "505", "601",
]);

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Outcome = { status: "paid" | "failed" | "unknown" | "review"; description: string; raw?: unknown };

// Classifies the query/body parameters AlinmaPay appends to the receipt (return)
// URL after the customer finishes the hosted payment page. This is the primary
// confirmation channel when the server-to-server inquiry API is unavailable.
async function classifyReturnParams(
  params: Record<string, unknown>,
  payment: { transaction_id?: string | null; tabby_payment_id?: string | null; amount: number },
): Promise<Outcome> {
  const get = (...keys: string[]) => {
    for (const k of Object.keys(params)) {
      if (keys.some((key) => key.toLowerCase() === k.toLowerCase())) {
        const v = params[k];
        if (v !== undefined && v !== null && String(v).length > 0) return String(v);
      }
    }
    return "";
  };

  const result = get("result", "status", "paymentStatus").toUpperCase();
  const code = get("responseCode", "response_code", "respCode", "code").trim();
  const description = get("responseDescription", "reason", "message") || result || code;
  const trackId = get("trackId", "trackid", "orderId", "order_id", "merchantOrderId");
  const gatewayTxn = get("transactionId", "paymentId", "tranId");
  const signature = get("signature", "hash");

  if (!result && !code) return { status: "unknown", description: "No return parameters" };

  // The return must belong to this payment.
  const belongs =
    (!!trackId && !!payment.transaction_id && trackId === String(payment.transaction_id)) ||
    (!!gatewayTxn && !!payment.tabby_payment_id && gatewayTxn === String(payment.tabby_payment_id));

  if (!belongs) {
    return { status: "unknown", description: "Return parameters do not match this payment" };
  }

  const success =
    result === "SUCCESS" || result === "SUCCESSFUL" || result === "PAID" || result === "CAPTURED" ||
    ["0", "00", "000", "1", "001"].includes(code);
  const failure =
    result === "FAILURE" || result === "UNSUCCESSFUL" || result === "TIMEOUT" ||
    result === "DECLINED" || result === "CANCELED" || result === "CANCELLED" ||
    (!!code && FAILURE_CODES.has(code));

  if (failure) return { status: "failed", description: description || "Payment declined" };
  if (!success) return { status: "unknown", description: description || "Inconclusive return status" };

  // The return URL is visible to (and editable by) the customer: a "success" there only counts
  // when the bank's signature verifies. An unsigned success is not activated and not discarded;
  // it goes to an admin under review.
  const merchantKey = (Deno.env.get("ALINMA_MERCHANT_KEY") || "").trim();
  if (!signature || !merchantKey || !(gatewayTxn || trackId)) {
    return { status: "review", description: "Unsigned success on the return page" };
  }
  const expected = await sha256Hex(
    `${gatewayTxn || trackId}|${merchantKey}|${code}|${Number(payment.amount).toFixed(2)}`,
  );
  if (expected.toLowerCase() !== signature.toLowerCase()) {
    console.warn("Return signature mismatch — ignoring return params");
    return { status: "unknown", description: "Return signature mismatch" };
  }
  const returnedAmount = get("amount", "amt", "transactionAmount");
  if (returnedAmount && !amountsMatch(returnedAmount, payment.amount)) {
    return { status: "review", description: "Returned amount differs from the payment" };
  }

  return { status: "paid", description: description || "Payment successful (gateway return)" };
}

// Status inquiry: same pay-request endpoint with paymentType "10" (see _shared/alinmaGateway.ts).
async function inquire(
  payment: { transaction_id?: string | null; tabby_payment_id?: string | null; amount: number },
): Promise<Outcome & { log: Record<string, unknown> }> {
  const terminalId = (Deno.env.get("ALINMA_TERMINAL_ID") || "").trim();
  const password = (Deno.env.get("ALINMA_TERMINAL_PASSWORD") || "").trim();
  const merchantKey = (Deno.env.get("ALINMA_MERCHANT_KEY") || "").trim();
  if (!terminalId || !password || !merchantKey || !payment.transaction_id) {
    return { status: "unknown", description: "Gateway not configured", log: {} };
  }
  const { verdict, httpStatus, raw } = await inquireAlinma({
    baseUrl: BASE,
    terminalId,
    password,
    merchantKey,
    merchantIp: (Deno.env.get("ALINMA_MERCHANT_IP") || "").trim() || "212.118.0.1",
    orderId: String(payment.transaction_id),
    bankTransactionId: payment.tabby_payment_id ? String(payment.tabby_payment_id) : null,
    amount: payment.amount,
    payment,
  });
  console.log(`inquiry ${payment.transaction_id} -> HTTP ${httpStatus}: ${verdict.status} (${verdict.description})`);
  return {
    status: verdict.status,
    description: `inquiry: ${verdict.description}`,
    log: { inquiry_http: httpStatus, inquiry_status: verdict.status, inquiry_answer: safeForLog(raw) },
  };
}

// The bank's own answer on the receipt URL arrives encrypted in `data`. Decrypting it with the
// merchant key proves it came from the bank; it must still name this payment and its amount.
function readEncryptedReturn(
  params: Record<string, unknown>,
  payment: { transaction_id?: string | null; tabby_payment_id?: string | null; amount: number },
): (Outcome & { log: Record<string, unknown> }) | null {
  const dataKey = Object.keys(params).find((k) => k.toLowerCase() === "data");
  if (!dataKey) return null;
  const merchantKey = (Deno.env.get("ALINMA_MERCHANT_KEY") || "").trim();
  const decrypted = decryptAlinmaData(params[dataKey], merchantKey);
  if (!decrypted) {
    return { status: "unknown", description: "Receipt data did not decrypt", log: { receipt_decrypted: false } };
  }
  const verdict = readBankMessage(decrypted, payment);
  return {
    status: verdict.status,
    description: `receipt: ${verdict.description}`,
    log: { receipt_decrypted: true, receipt: safeForLog(decrypted), receipt_status: verdict.status },
  };
}

// Bank inquiries are rate-limited per payment so no page (or loop) can flood the bank.
// deno-lint-ignore no-explicit-any
async function checkedWithin(admin: any, paymentId: string, seconds: number, source?: string): Promise<boolean> {
  let q = admin
    .from("security_audit_logs")
    .select("id")
    .eq("record_id", paymentId)
    .eq("action_type", "alinma_bank_check")
    .gte("created_at", new Date(Date.now() - seconds * 1000).toISOString());
  if (source) q = q.eq("details->>source", source);
  const { data } = await q.limit(1);
  return Array.isArray(data) && data.length > 0;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!.trim();
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!.trim();
    const anonKey = (Deno.env.get("SUPABASE_ANON_KEY") || "").trim();
    const admin = createClient(supabaseUrl, serviceKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !anonKey) return json({ error: "Unauthorized" }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authErr } = await authClient.auth.getUser();
    const user = authData?.user;
    if (authErr || !user) return json({ error: "Unauthorized" }, 401);

    const { data: isAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "admin" });

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const paymentId = typeof body.paymentId === "string" ? body.paymentId.trim() : "";
    const reconcileAll = body.reconcileAll === true;

    // ---- Admin bulk reconciliation of stuck pending payments ----
    if (reconcileAll) {
      if (!isAdmin) return json({ error: "Forbidden" }, 403);

      const { data: pendings } = await admin
        .from("payments")
        .select("id, transaction_id, tabby_payment_id, amount, status, notes, needs_review")
        .in("status", ["pending", "failed"])
        .eq("payment_method", "online")
        .gte("created_at", new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString())
        .order("created_at", { ascending: false })
        .limit(100);

      const results: Record<string, unknown>[] = [];
      for (const p of pendings ?? []) {
        if (!p.transaction_id) continue;
        // Failed ones are only re-checked when they failed for lack of an answer, not a decline.
        const autoFailedRow = p.status === "failed" && /Auto-failed: no confirmation/.test(String(p.notes || ""));
        if (p.status === "failed" && !autoFailedRow) continue;
        if (await checkedWithin(admin, p.id, 10 * 60)) {
          results.push({ payment_id: p.id, status: "skipped", description: "Checked with the bank in the last 10 minutes" });
          continue;
        }
        const outcome = await inquire(p);
        await admin.from("security_audit_logs").insert({
          action_type: "alinma_bank_check",
          table_name: "payments",
          record_id: p.id,
          details: { source: "admin_reconcile", outcome: outcome.status, description: outcome.description, ...outcome.log },
        });
        if (outcome.status === "paid" || (outcome.status === "failed" && p.status === "pending")) {
          await admin
            .from("payments")
            .update({
              status: outcome.status,
              paid_at: outcome.status === "paid" ? new Date().toISOString() : null,
              notes: `${p.notes ? `${p.notes} | ` : ""}AlinmaPay ${outcome.description}`,
            })
            .eq("id", p.id)
            .in("status", autoFailedRow ? ["pending", "failed"] : ["pending"]);
        }
        results.push({ payment_id: p.id, status: outcome.status, description: outcome.description });
      }

      return json({
        success: true,
        checked: results.length,
        paid: results.filter((r) => r.status === "paid").length,
        failed: results.filter((r) => r.status === "failed").length,
        unknown: results.filter((r) => r.status === "unknown").length,
        results,
      });
    }

    // ---- Single payment verification ----
    if (!paymentId) return json({ error: "paymentId is required" }, 400);

    const { data: payment } = await admin
      .from("payments")
      .select("id, user_id, course_id, amount, status, notes, needs_review, transaction_id, tabby_payment_id, payment_method")
      .eq("id", paymentId)
      .maybeSingle();

    if (!payment) return json({ error: "Payment not found" }, 404);
    if (payment.user_id !== user.id && !isAdmin) return json({ error: "Forbidden" }, 403);

    const autoFailed = payment.status === "failed" && /Auto-failed: no confirmation/.test(String(payment.notes || ""));
    if (payment.status !== "pending" && !autoFailed) {
      return json({ success: true, status: payment.status, already_processed: true });
    }

    const returnParams = (body.gatewayParams && typeof body.gatewayParams === "object")
      ? body.gatewayParams as Record<string, unknown>
      : {};
    const checkLog: Record<string, unknown> = { return_param_keys: Object.keys(returnParams) };

    // 1. The bank's encrypted answer on the receipt URL.
    let outcome: Outcome = { status: "unknown", description: "" };
    const fromReceipt = readEncryptedReturn(returnParams, payment);
    if (fromReceipt) {
      Object.assign(checkLog, fromReceipt.log);
      if (fromReceipt.status !== "unknown") outcome = fromReceipt;
    }

    // 2. Ask the bank directly (at most once a minute per payment; the return page retries).
    const inquiryAllowed = !(await checkedWithin(admin, payment.id, 60));
    if (outcome.status === "unknown" && inquiryAllowed) {
      const fromInquiry = await inquire(payment);
      Object.assign(checkLog, fromInquiry.log);
      if (fromInquiry.status !== "unknown") outcome = fromInquiry;
      else if (!outcome.description) outcome = fromInquiry;
    }

    // 3. Plain (unencrypted) parameters on the return URL: never activate by themselves.
    if (outcome.status === "unknown") {
      if (Object.keys(returnParams).length > 0) {
        console.log("return params:", JSON.stringify(returnParams));
        const fromReturn = await classifyReturnParams(returnParams, payment);
        console.log("return classification:", fromReturn.status, fromReturn.description);
        if (fromReturn.status !== "unknown") outcome = fromReturn;
      }
    }


    // The safety net (expire_stale_online_payments) relies on a return-page entry existing,
    // so the customer's return is always recorded once even when the inquiry was skipped.
    const checkSource = isAdmin && payment.user_id !== user.id ? "admin" : "return_page";
    const mustLog = inquiryAllowed || !!fromReceipt ||
      (checkSource === "return_page" && !(await checkedWithin(admin, payment.id, 60, "return_page")));
    if (mustLog) await admin.from("security_audit_logs").insert({
      user_id: payment.user_id,
      action_type: "alinma_bank_check",
      table_name: "payments",
      record_id: payment.id,
      details: { source: checkSource, outcome: outcome.status, description: outcome.description, ...checkLog },
    });

    // No conclusive answer from the bank → the payment stays pending.
    // There is intentionally NO flag that lets the caller force "paid": a customer who comes
    // back from (or simply leaves) the bank page is not proof that money was received.
    if (outcome.status === "unknown") {
      if (payment.needs_review) {
        return json({ success: true, status: "under_review", details: "Waiting for an admin to confirm with the bank" });
      }
      return json({ success: true, status: autoFailed ? "failed" : "pending", details: outcome.description || "Awaiting gateway confirmation" });
    }

    if (outcome.status === "review") {
      if (payment.needs_review) {
        return json({ success: true, status: "under_review", details: outcome.description });
      }
      await admin
        .from("payments")
        .update({
          status: "pending",
          needs_review: true,
          review_reason: "return_page:unsigned_success",
          review_flagged_at: new Date().toISOString(),
          notes: `${payment.notes ? `${payment.notes} | ` : ""}Return page reported success without bank signature — needs review`,
        })
        .eq("id", payment.id)
        .in("status", ["pending", "failed"]);
      await admin.from("security_audit_logs").insert({
        user_id: payment.user_id,
        action_type: "alinma_return_needs_review",
        table_name: "payments",
        record_id: payment.id,
        details: { description: outcome.description },
      });
      await notifyAdminsOfReview(admin, payment, "return page");
      return json({ success: true, status: "under_review", details: outcome.description });
    }

    // Only close a payment that is still pending, so we never overwrite a result the bank
    // webhook (or another request) has already recorded.
    const { data: updatedRows, error: updErr } = await admin
      .from("payments")
      .update({
        status: outcome.status,
        paid_at: outcome.status === "paid" ? new Date().toISOString() : null,
        notes: `${payment.notes ? `${payment.notes} | ` : ""}AlinmaPay ${outcome.description}`,
      })
      .eq("id", payment.id)
      .in("status", autoFailed ? ["pending", "failed"] : ["pending"])
      .select("id");

    if (updErr) {
      console.error("payment update error", updErr);
      return json({ error: "Failed to update payment" }, 500);
    }

    if (!updatedRows || updatedRows.length === 0) {
      const { data: latest } = await admin
        .from("payments")
        .select("status")
        .eq("id", payment.id)
        .maybeSingle();
      return json({ success: true, status: latest?.status ?? "pending", already_processed: true });
    }

    if (outcome.status === "paid" && payment.course_id && payment.user_id) {
      // Enrollment itself is done by the database trigger on payments.status -> 'paid'
      // (finalize_paid_payment), which applies the correct installment percentage.
      // It must NOT be repeated here with a hard-coded 100%.
      await admin.from("notifications").insert({
        user_id: payment.user_id,
        title: "Payment Successful",
        title_ar: "تم الدفع وتفعيل الدورة بنجاح",
        message: "Your payment was confirmed and the course is now active.",
        message_ar: "تم تأكيد الدفع وتفعيل الدورة في حسابك بنجاح.",
        type: "success",
        link: `/courses/${payment.course_id}`,
      });
    }

    await admin.from("security_audit_logs").insert({
      user_id: payment.user_id,
      action_type: "alinma_inquiry",
      table_name: "payments",
      record_id: payment.id,
      details: { status: outcome.status, description: outcome.description },
    });

    return json({ success: true, status: outcome.status, details: outcome.description });
  } catch (e) {
    console.error("verify-alinma-payment error", e);
    return json({ error: e instanceof Error ? e.message : "Unknown error" }, 500);
  }
});
