import { exportFileName, IMPORT_LISTS, type MasterListKind } from "@bms-carvolf/core/features/platform/masters/import-columns";
import { masterExport } from "@bms-carvolf/core/features/platform/masters/import-export";
import { exportPlatformCsv } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /admin/master/export/<kind>: the whole master list in its import columns, to edit and import
 * back (import-columns.ts). Console users with the list's area.
 */
async function get(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!Object.hasOwn(IMPORT_LISTS, kind)) return new Response("Not found", { status: 404 });
  const k = kind as MasterListKind;
  const list = IMPORT_LISTS[k];
  return exportPlatformCsv({
    area: list.area,
    request,
    filename: () => exportFileName(k),
    build: async () => {
      const { header, rows } = await masterExport(k);
      return { header, rows, audit: { entityType: "master_export", summary: `Exported ${rows.length} ${list.title}` } };
    },
  });
}

export const GET = surfaceRoute(get);
