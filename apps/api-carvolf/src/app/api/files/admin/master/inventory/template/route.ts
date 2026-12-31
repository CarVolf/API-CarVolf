import { inventoryTemplate } from "@bms-carvolf/core/features/platform/masters/inventory-template";
import { exportPlatformFile } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /admin/master/inventory/template: the Inventory Master bulk-update template (.xlsx): every
 * current item, with Category and Brand dropdowns filled from the Parts Master
 * (inventory-template.ts). Super Admins only; checked here, not just by hiding the button.
 */
async function get(request: Request) {
  return exportPlatformFile({
    area: "parts_master",
    superAdmin: true,
    type: "xlsx",
    request,
    filename: () => "inventory-master-template",
    build: async () => {
      const { bytes, lists, items } = await inventoryTemplate();
      return {
        body: bytes,
        audit: { entityType: "master_template", summary: `Downloaded the Inventory Master template (${items} ${items === 1 ? "item" : "items"}, ${lists.categories.length} categories, ${lists.brands.length} brands)` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
