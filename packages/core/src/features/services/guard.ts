import "server-only";
import { can, hasFeature } from "@bms-carvolf/authorization/access";
import { assertCan, ForbiddenError } from "../../server/auth/session";

const OFF = "Services aren't turned on for this garage. Ask CarVolf to turn them on.";

/**
 * Who may see a garage's services: people with Settings V, while Services is on for the garage. Throws
 * instead of redirecting, for the mobile API. `canEdit` answers as assertManageServices would.
 */
export async function assertViewServices() {
  const ctx = await assertCan("settings", "view");
  if (!hasFeature(ctx.access, "job_services")) throw new ForbiddenError(OFF);
  return { ctx, canEdit: !ctx.support && can(ctx.access, "settings", "settings") };
}

/**
 * Who may change a garage's services: its own people with Settings S (Garage Admin by default),
 * while a Super Admin has Services on for the garage. CarVolf support mode acts as a Garage Admin,
 * so it is refused here: CarVolf only switches Services on or off (docs/security/rbac-permission-matrix.md).
 */
export async function assertManageServices() {
  const ctx = await assertCan("settings", "settings");
  if (ctx.support) throw new ForbiddenError("Only the garage can change its services. CarVolf turns Services on or off in Garage Features.");
  if (!hasFeature(ctx.access, "job_services")) throw new ForbiddenError(OFF);
  return ctx;
}
