import { apiRoute, ok } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { can } from "@bms-carvolf/authorization/access";
import { todayIST } from "@/features/invoices/billing";
import { DEFAULT_PERIOD, OVERVIEW_PERIODS, overviewRange, type OverviewPeriod } from "@/features/overview/periods";
import { engineerPerformance, headline, pendingQueue, ratingSummary, recentActivity, revenueSeries, type Scope } from "@/features/overview/queries";

/**
 * GET /api/v1/overview?period=today|yesterday|7d|month|last_month|quarter|year
 * The web's Overview dashboard for the chosen branch: headline numbers, workshop status, rating,
 * the last six months' revenue, engineer performance, and, as on the web, Pending Payments only
 * with Payments view and Recent Activity (garage-wide) only for people who see every branch.
 */
export const GET = apiRoute(async (request) => {
  const ctx = await assertCan("dashboard", "view");
  const asked = new URL(request.url).searchParams.get("period");
  const period: OverviewPeriod = OVERVIEW_PERIODS.includes(asked as OverviewPeriod) ? (asked as OverviewPeriod) : DEFAULT_PERIOD;
  const today = todayIST();
  const range = overviewRange(period, today);
  const scope: Scope = { garageId: ctx.garage.id, branchIds: [ctx.branch.id] };
  const canPayments = can(ctx.access, "payments", "view");
  const [head, rating, revenue, engineers, pending, activity] = await Promise.all([
    headline(scope, range, today),
    ratingSummary(scope, range),
    revenueSeries(scope, today),
    engineerPerformance(scope, range),
    canPayments ? pendingQueue(scope, today) : Promise.resolve(null),
    ctx.seesAllBranches ? recentActivity(ctx.garage.id) : Promise.resolve(null),
  ]);
  return ok({
    period,
    range,
    branch: { id: ctx.branch.id, name: ctx.branch.name },
    headline: head,
    rating,
    revenue,
    engineers: engineers.map((e) => ({ ...e })),
    pending,
    activity: activity?.map((a) => ({ id: a.id, actor: a.actor, summary: a.summary, createdAt: a.createdAt })) ?? null,
  });
});
