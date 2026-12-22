import { ok, apiRoute } from "@bms-carvolf/core/server/api/handler";
import { db } from "@bms-carvolf/core/server/db";
import { readBrandColor } from "@bms-carvolf/core/features/garage-profile/brand-color-store";

/**
 * GET /api/v1/me: who is signed in, where they are working, and what they may do. The app shows or
 * hides screens from `access`, as the web does with can(); the server still checks every action.
 * Send X-CarVolf-Garage / X-CarVolf-Branch to choose among `memberships` and `branches`.
 * `garage.brandColor` is the garage's own primary colour ("#RRGGBB", uppercase) while its subscription
 * is active, otherwise null: the app then uses the CarVolf default.
 * `garage.products` are the garage's product lines and `branches[].products` the ones each branch
 * uses. `access.modules` already follows the chosen branch's lines, so an app that ignores both
 * still hides what is off.
 */
export const GET = apiRoute(async (_request, ctx) => {
  const brand = ctx.garage ? await readBrandColor(db, ctx.garage.id) : null;
  return ok({
    user: ctx.user,
    memberships: ctx.memberships,
    garage: ctx.garage ? { ...ctx.garage, brandColor: brand?.effective ?? null, products: ctx.products } : null,
    branch: ctx.branch,
    branches: ctx.branches,
    staff: ctx.staff,
    access: ctx.access,
  });
});
