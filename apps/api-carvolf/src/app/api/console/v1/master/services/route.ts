import { consoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { counts } from "@bms-carvolf/core/server/api/console-master";
import { ok } from "@bms-carvolf/core/server/api/handler";
import { listFacilities } from "@bms-carvolf/core/features/platform/masters/facility-queries";

/**
 * GET /api/console/v1/master/services: branch facilities. Read only. `categories` is always empty: garages have managed
 * their own services since 24 Dec 2026, and it stays in the answer for the app versions that still list it.
 */
export const GET = consoleRoute({ area: "service_master" }, async () => {
  const facilities = await listFacilities();
  return ok({
    categories: [],
    facilities: facilities.map((f) => ({ id: f.id, name: f.name, detail: null, meta: counts([f.branches, "branch", "branches"]), status: null })),
  });
});
