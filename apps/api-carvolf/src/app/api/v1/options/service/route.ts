import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { assertManageServices } from "@bms-carvolf/core/features/services/guard";
import { servicePartOptions } from "@bms-carvolf/core/features/services/queries";
import { TAX_RATE_OPTIONS } from "@bms-carvolf/core/features/settings/settings-schemas";

/** GET /api/v1/options/service: what Add and Edit Service offer: the garage's active parts and the GST rates (basis points). */
export const GET = apiRoute(async () => {
  await assertManageServices();
  return ok({ parts: await servicePartOptions(), gstRates: TAX_RATE_OPTIONS });
});
