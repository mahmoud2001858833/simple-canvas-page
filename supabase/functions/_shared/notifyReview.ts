// Tells every admin that a payment is waiting for a manual bank check.
// deno-lint-ignore no-explicit-any
export async function notifyAdminsOfReview(admin: any, payment: { id: string; amount?: unknown }, source: string) {
  try {
    const { data: admins } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    if (!admins?.length) return;
    const amount = Number(payment.amount || 0).toFixed(2);
    await admin.from("notifications").insert(
      admins.map((a: { user_id: string }) => ({
        user_id: a.user_id,
        title: "Payment needs review",
        title_ar: "دفعة بحاجة لمراجعة",
        message: `A ${amount} SAR payment reported success (${source}) without bank proof. Check the bank portal, then confirm or reject it in Payments.`,
        message_ar: `دفعة بقيمة ${amount} ر.س وصلت كناجحة (${source}) بدون إثبات من البنك. تحقّق من بوابة البنك ثم أكّدها أو ارفضها من صفحة المدفوعات.`,
        type: "warning",
        link: "/admin?tab=payments",
      })),
    );
  } catch (e) {
    console.warn("notifyAdminsOfReview failed", e);
  }
}
