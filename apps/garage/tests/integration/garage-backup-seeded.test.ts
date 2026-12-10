import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/*
 * Opt-in (BACKUP_SEED_CHECK=1): backs up and restores every garage in a seeded database
 * (npm run db:seed) and checks each comes back exactly, with the time and size of each step.
 * Not part of the normal run because it needs the demo data and rewrites every garage.
 */

const url = process.env.TEST_DATABASE_URL;
process.env.BACKUP_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");

const { createBackup, readGarageRows } = await import("@bms-carvolf/core/server/backup/create");
const { openBackupFor, restoreBackup } = await import("@bms-carvolf/core/server/backup/restore");
const { backupPlan } = await import("@bms-carvolf/core/server/backup/tables");

describe.skipIf(!url || !process.env.BACKUP_SEED_CHECK)("garage backup on seeded data (opt-in)", () => {
  it("round-trips every garage exactly", async () => {
    const pool = new Pool({ connectionString: url, max: 3 });
    const db = drizzle(pool, { schema, casing: "snake_case" });
    const restorable = new Set(backupPlan().filter((t) => t.mode === "restore" && t.name !== "document_sequence").map((t) => t.name));
    const snapshot = async (garageId: string) => {
      const { rows } = await readGarageRows(db, garageId);
      return Object.fromEntries([...rows].filter(([t]) => restorable.has(t)).map(([t, l]) => [t, [...l].sort()]));
    };
    const [someone] = await db.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email }).from(schema.user).limit(1);
    const garages = await db.select({ id: schema.garage.id, code: schema.garage.code, name: schema.garage.name }).from(schema.garage);
    for (const g of garages) {
      const before = await snapshot(g.id);
      const t0 = performance.now();
      const backup = await createBackup({ garageId: g.id, kind: "manual", userId: null });
      const t1 = performance.now();
      const safety = await createBackup({ garageId: g.id, kind: "pre_restore", userId: null });
      const t2 = performance.now();
      const result = await restoreBackup({
        garageId: g.id,
        opened: openBackupFor(g.id, backup.file),
        backupId: backup.id,
        safetyBackupId: safety.id,
        actor: { user: someone!, garage: { id: g.id, name: g.name, code: g.code, status: "active" }, staff: null },
      });
      const t3 = performance.now();
      const records = Object.values(backup.rowCounts).reduce((a, b) => a + b, 0);
      console.info(`[seed-check] ${g.code}: ${records} records, ${backup.sizeBytes} bytes; backup ${(t1 - t0).toFixed(0)} ms, restore ${(t3 - t2).toFixed(0)} ms; skipped ${JSON.stringify(result.skipped)}`);
      expect(result.skipped).toEqual({});
      expect(await snapshot(g.id)).toEqual(before);
    }
    await pool.end();
  }, 600_000);
});
