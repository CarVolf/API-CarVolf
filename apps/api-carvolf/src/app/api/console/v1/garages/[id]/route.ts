import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { ApiError, ok } from "@bms-carvolf/core/server/api/handler";
import { garageProductLines } from "@bms-carvolf/core/features/platform/products/queries";
import { getGarageHeader, getGarageOverview } from "@bms-carvolf/core/features/platform/garages/queries";

/**
 * GET /api/console/v1/garages/{id}: one live garage's header and overview (details, branches, owner,
 * recent history), as the console's garage page shows them, and its product lines. Lines are read
 * only here: a Super Admin switches them on the web. Archived or unknown: 404.
 */
export const GET = consoleRoute<{ id: string }>({ area: "garages" }, async (_request, _ctx, route) => {
  const { id } = await route.params;
  const header = await getGarageHeader(id);
  const [overview, lines] = header ? await Promise.all([getGarageOverview(id), garageProductLines(id)]) : [null, null];
  if (!header || !overview || !lines) throw new ApiError(404, "not_found", "That garage doesn't exist or has been archived.");
  const g = overview.garage;
  return ok({
    id: header.id,
    name: header.name,
    code: header.code,
    status: header.status,
    requiresApproval: header.requiresApproval,
    plan: header.planId ? { id: header.planId, name: header.planName, cycle: header.cycle, status: header.subscriptionStatus } : null,
    products: lines.lines.map((l) => ({ key: l.key, label: l.label, on: l.on, since: l.since?.toISOString() ?? null })),
    legalName: g.legalName,
    type: g.type,
    gstin: g.gstin,
    phone: g.phone,
    email: g.email,
    website: g.website,
    createdAt: g.createdAt.toISOString(),
    approvedAt: g.approvedAt?.toISOString() ?? null,
    owner: overview.owner,
    branches: overview.branches.map((b) => ({
      id: b.id,
      name: b.name,
      code: b.code,
      isPrimary: b.isPrimary,
      status: b.status,
      city: b.city,
      state: b.state,
      addressLine1: b.addressLine1,
      addressLine2: b.addressLine2,
      pincode: b.pincode,
      phone: b.phone,
    })),
    history: overview.history.map((h) => ({ id: h.id, action: h.action, summary: h.summary, actor: h.actor, at: h.at.toISOString() })),
  });
});
