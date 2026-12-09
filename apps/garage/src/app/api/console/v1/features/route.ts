import { MODULES } from "@bms-carvolf/config/modules";
import { consoleRoute } from "@/server/api/console-handler";
import { ok } from "@/server/api/handler";
import { TOGGLEABLE, featureMatrix } from "@/features/platform/features/queries";

/**
 * GET /api/console/v1/features: every switchable module, with how many garages have it on and how many have an
 * override, as the web's Features page shows them. Per-garage detail is /features/garages/{id}. Read only.
 */
export const GET = consoleRoute({ area: "features" }, async () => {
  const matrix = await featureMatrix();
  return ok({
    garages: matrix.garages.length,
    modules: TOGGLEABLE.map((key) => ({
      key,
      label: MODULES.find((m) => m.key === key)?.label ?? key,
      on: matrix.modules[key]?.on ?? 0,
      overridden: matrix.modules[key]?.overridden ?? 0,
    })),
  });
});
