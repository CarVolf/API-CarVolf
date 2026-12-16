import "server-only";
import { eq } from "drizzle-orm";
import { garage } from "@bms-carvolf/database/schema";
import { db } from "../db";
import { readGarageRows } from "./create";
import { backupPlan } from "./tables";
import { buildXlsx, type Sheet } from "./xlsx";

/*
 * Settings → Backups → Download Full Copy: everything a backup holds, as a readable Excel workbook
 * the garage keeps on its own computer and opens without CarVolf. One sheet per table, read in one
 * consistent snapshot like a backup. It can't be restored (the encrypted backup file is for that).
 *
 * Left out: link and scan tokens (rating links, vehicle QR codes, gate passes) and the attendance
 * QR secret, so a copy that leaks can't be used to act as the garage or its customers.
 */

/** Columns blanked in the copy: anything that works as a key on its own. */
export const REDACTED_COLUMN = /(^|_)(token|secret|password|hash)$/;
/** garage_setting rows whose value is blanked. */
export const REDACTED_SETTINGS = new Set(["attendance"]);

export function fullCopyFileName(code: string, at: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const ist = new Date(at.getTime() + 5.5 * 3600_000); // file names follow the garage's clock (IST)
  return `carvolf-${code.toLowerCase()}-full-copy-${ist.getUTCFullYear()}-${p(ist.getUTCMonth() + 1)}-${p(ist.getUTCDate())}-${p(ist.getUTCHours())}${p(ist.getUTCMinutes())}.xlsx`;
}

/** One table's rows as a sheet, with redaction applied. Exported for tests. */
export function tableSheet(name: string, columns: string[], jsonRows: string[]): Sheet {
  const keep = columns.filter((c) => !REDACTED_COLUMN.test(c));
  const rows = jsonRows.map((line) => {
    const r = JSON.parse(line) as Record<string, unknown>;
    if (name === "garage_setting" && REDACTED_SETTINGS.has(String(r.key))) r.value = "(left out)";
    return keep.map((c) => r[c] ?? null);
  });
  return { name, columns: keep, rows };
}

export async function buildFullCopy(garageId: string): Promise<{ file: Uint8Array; fileName: string; rows: number }> {
  const [g] = await db.select({ code: garage.code, name: garage.name }).from(garage).where(eq(garage.id, garageId));
  if (!g) throw new Error("Garage not found.");
  const snapshot = await db.transaction((tx) => readGarageRows(tx, garageId), { isolationLevel: "repeatable read", accessMode: "read only" });
  const now = new Date();
  const sheets = backupPlan().map((t) => tableSheet(t.name, t.columns, snapshot.rows.get(t.name) ?? []));
  const rows = sheets.reduce((n, s) => n + s.rows.length, 0);
  const about: Sheet = {
    name: "About",
    columns: ["Item", "Value"],
    rows: [
      ["Garage", g.name],
      ["Garage ID", g.code],
      ["Made", now.toISOString()],
      ["Records", rows],
      ["Money", "Amounts are in paise: divide by 100 for rupees (149950 = ₹1,499.50). Tax rates are in basis points (1800 = 18%)."],
      ["Restoring", "This copy is for reading. To restore, use an encrypted backup file from Settings → Backups."],
      ["Left out", "Link and scan tokens (rating links, vehicle QR codes, gate passes) and the attendance QR secret."],
      ...sheets.map((s) => [`Sheet: ${s.name}`, `${s.rows.length} rows`]),
    ],
  };
  return { file: buildXlsx([about, ...sheets]), fileName: fullCopyFileName(g.code, now), rows };
}
