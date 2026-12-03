import { ok, apiRoute } from "@/server/api/handler";

/**
 * GET /api/v1/me: who is signed in, where they are working, and what they may do. The app shows or
 * hides screens from `access`, as the web does with can(); the server still checks every action.
 * Send X-CarVolf-Garage / X-CarVolf-Branch to choose among `memberships` and `branches`.
 */
export const GET = apiRoute(async (_request, ctx) =>
  ok({
    user: ctx.user,
    memberships: ctx.memberships,
    garage: ctx.garage,
    branch: ctx.branch,
    branches: ctx.branches,
    staff: ctx.staff,
    access: ctx.access,
  }),
);
