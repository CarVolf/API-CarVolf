import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "../../server/db";
import { fuelMaster, transmissionMaster, vehicleSegmentMaster } from "@bms-carvolf/database/schema";

const LISTS = {
  fuel: { table: fuelMaster, message: "Choose a fuel type from the list." },
  transmission: { table: transmissionMaster, message: "Choose a transmission from the list." },
  segment: { table: vehicleSegmentMaster, message: "Choose a segment from the list." },
} as const;

type Field = keyof typeof LISTS;
type Values = Partial<Record<Field, string | null | undefined>>;

/**
 * Field errors when a submitted fuel, transmission or segment code isn't in its master list, or
 * has been set Inactive. `current` is what the record holds now: keeping an inactive value is
 * allowed, so editing an old vehicle never forces a change. Null when everything is fine.
 */
export async function vehicleOptionErrors(values: Values, current: Values = {}): Promise<Record<string, string[]> | null> {
  const errors: Record<string, string[]> = {};
  await Promise.all(
    (Object.keys(LISTS) as Field[]).map(async (field) => {
      const code = values[field];
      if (!code) return;
      const { table, message } = LISTS[field];
      const [row] = await db.select({ status: table.status }).from(table).where(inArray(table.code, [code])).limit(1);
      if (!row || (row.status === "inactive" && current[field] !== code)) errors[field] = [message];
    }),
  );
  return Object.keys(errors).length ? errors : null;
}
