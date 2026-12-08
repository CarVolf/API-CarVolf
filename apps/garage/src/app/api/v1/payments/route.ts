import { apiRoute, ok } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { collectionsOverview } from "@/features/payments/queries";
import { PERIODS, type Period } from "@/features/payments/periods";

/**
 * GET /api/v1/payments?period=month|last_month|fy
 * The web's Payments page for the chosen branch: collected, today, collection rate, pending, the
 * last six months, collections by method and the ten latest receipts.
 */
export const GET = apiRoute(async (request) => {
  await assertCan("payments", "view");
  const asked = new URL(request.url).searchParams.get("period");
  const period: Period = PERIODS.includes(asked as Period) ? (asked as Period) : "month";
  const o = await collectionsOverview(period);
  return ok({
    period,
    range: o.range,
    collected: o.collected,
    today: o.today,
    rate: o.rate,
    issuedValue: o.issuedValue,
    pending: o.pending,
    trend: o.trend,
    methods: o.methods,
    recent: o.recent.map((r) => ({
      id: r.id,
      receiptNumber: r.receiptNumber,
      method: r.method,
      amount: Number(r.amount),
      receivedAt: r.receivedAt,
      customerName: r.customerName,
      invoices: r.invoices,
    })),
  });
});
