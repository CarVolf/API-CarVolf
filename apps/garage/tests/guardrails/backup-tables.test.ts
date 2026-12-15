import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { BACKUP_TABLES, backupPlan, schemaTables, sqlName } from "@bms-carvolf/core/server/backup/tables";

/*
 * Garage backups must keep up with the schema (docs/architecture/garage-backup-and-caching.md).
 * A new table has to be classified in packages/core/src/server/backup/tables.ts before this passes.
 */

describe("garage backup table registry", () => {
  const tables = schemaTables();

  it("classifies every table in the schema, and only those", () => {
    const missing = [...tables.keys()].filter((t) => !(t in BACKUP_TABLES));
    const stale = Object.keys(BACKUP_TABLES).filter((t) => !tables.has(t));
    expect(missing, "Add these tables to BACKUP_TABLES (restore, reference or skip) in packages/core/src/server/backup/tables.ts").toEqual([]);
    expect(stale, "These BACKUP_TABLES entries are no longer in the schema").toEqual([]);
  });

  it("only skips a garage table for a stated reason", () => {
    const skipped = Object.entries(BACKUP_TABLES).filter(([name, e]) => {
      if (e.mode !== "skip") return false;
      const t = tables.get(name)!;
      return getTableConfig(t).columns.some((c) => sqlName(c) === "garage_id") && !["platform", "runtime", "backup"].includes(e.why);
    });
    expect(skipped.map(([n]) => n)).toEqual([]);
  });

  it("orders restored tables parents first, with every child under a backed-up parent", () => {
    const plan = backupPlan();
    const position = new Map(plan.map((t, i) => [t.name, i]));
    for (const t of plan) {
      if (t.scope.by === "parent") {
        expect(position.has(t.scope.parent), `${t.name}'s parent ${t.scope.parent} must be backed up`).toBe(true);
        expect(t.columns).toContain(t.scope.column);
      }
      if (t.scope.by === "garage") expect(t.hasGarageId, `${t.name} is read by garage_id but has none`).toBe(true);
      if (t.mode !== "restore") continue;
      for (const fk of t.foreignKeys) {
        const parent = plan.find((p) => p.name === fk.refTable && p.mode === "restore");
        if (parent && fk.refTable !== t.name) expect(position.get(fk.refTable)!, `${t.name} must come after ${fk.refTable}`).toBeLessThan(position.get(t.name)!);
      }
    }
  });

  it("has no table outside a restore that would block deleting a restored row", () => {
    const restored = new Set(backupPlan().filter((t) => t.mode === "restore").map((t) => t.name));
    const blockers: string[] = [];
    for (const [name, t] of tables) {
      if (restored.has(name)) continue;
      for (const fk of getTableConfig(t).foreignKeys) {
        const ref = getTableConfig(fk.reference().foreignTable).name;
        if (restored.has(ref) && !["cascade", "set null"].includes(fk.onDelete ?? "no action")) blockers.push(`${name} → ${ref} (${fk.onDelete ?? "no action"})`);
      }
    }
    expect(blockers, "A restore deletes and re-inserts these tables' rows; a restricting foreign key from outside would stop it").toEqual([]);
  });
});
