import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";

/*
 * Applies migrations/*.sql to a real SQLite (D1 is SQLite) and checks that the Postgres rules we
 * ported still hold: CHECK constraints, partial and expression unique indexes, epoch-ms defaults.
 */
const appDir = path.resolve(import.meta.dirname, "..");
const migrationsDir = path.join(appDir, "migrations");

function migrate(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(path.join(migrationsDir, f), "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) db.exec(stmt);
    }
  }
  return db;
}

describe("D1 schema", () => {
  it("is generated from the current packages/database schema", () => {
    expect(() => execFileSync("node", ["scripts/sync-schema.mjs", "--check"], { cwd: appDir, stdio: "pipe" })).not.toThrow();
  });

  describe("migrations", () => {
    let db: DatabaseSync;
    const garageId = "0193e0a0-0000-7000-8000-000000000001";

    beforeEach(() => {
      db = migrate();
      db.prepare("insert into garage (id, code, name) values (?, ?, ?)").run(garageId, "G1", "Test Garage");
    });

    it("creates every table in the Postgres schema", () => {
      const { n } = db.prepare("select count(*) as n from sqlite_master where type = 'table' and name not like 'sqlite_%'").get() as { n: number };
      expect(n).toBe(96);
    });

    it("fills created_at with epoch milliseconds", () => {
      const row = db.prepare("select created_at from garage where id = ?").get(garageId) as { created_at: number };
      expect(Math.abs(row.created_at - Date.now())).toBeLessThan(60_000);
    });

    it("rejects a brand colour that isn't #RRGGBB", () => {
      db.prepare("update garage set brand_color = '#1A2b3C' where id = ?").run(garageId);
      expect(() => db.prepare("update garage set brand_color = 'red' where id = ?").run(garageId)).toThrow(/CHECK/);
      expect(() => db.prepare("update garage set brand_color = '#1A2B3CD' where id = ?").run(garageId)).toThrow(/CHECK/);
    });

    it("allows one primary branch per garage, ignoring archived ones", () => {
      const add = db.prepare("insert into branch (id, garage_id, code, name, is_primary, deleted_at) values (?, ?, ?, ?, ?, ?)");
      add.run("b1", garageId, "B1", "Main", 1, null);
      expect(() => add.run("b2", garageId, "B2", "Second", 1, null)).toThrow(/UNIQUE/);
      add.run("b3", garageId, "B3", "Old main", 1, Date.now());
    });

    it("keeps supplier names unique per garage regardless of case", () => {
      const add = db.prepare("insert into supplier (id, garage_id, name) values (?, ?, ?)");
      add.run("s1", garageId, "Bosch");
      expect(() => add.run("s2", garageId, "BOSCH")).toThrow(/UNIQUE/);
    });

    it("stores quantities as integer thousandths", () => {
      db.prepare("insert into branch (id, garage_id, code, name) values ('b1', ?, 'B1', 'Main')").run(garageId);
      db.prepare("insert into part (id, garage_id, name, part_number, selling_price) values ('p1', ?, 'Oil Filter (Swift)', 'OF-SW', 45000)").run(garageId);
      db.prepare("insert into stock_level (garage_id, part_id, branch_id, on_hand) values (?, 'p1', 'b1', 1500)").run(garageId);
      const row = db.prepare("select on_hand, typeof(on_hand) as t, reserved from stock_level").get() as { on_hand: number; t: string; reserved: number };
      expect(row).toEqual({ on_hand: 1500, t: "integer", reserved: 0 });
      expect(() => db.prepare("update stock_level set reserved = -1").run()).toThrow(/CHECK/);
    });

    it("loads seed/reference-data.sql onto fresh migrations, with foreign keys on", () => {
      const fresh = migrate();
      const seedSql = readFileSync(path.join(appDir, "seed", "reference-data.sql"), "utf8");
      fresh.exec(seedSql);
      const count = (t: string) => (fresh.prepare(`select count(*) as n from ${t}`).get() as { n: number }).n;
      expect({ state: count("state"), city: count("city"), plan: count("plan"), vehicle_variant: count("vehicle_variant"), inventory_master: count("inventory_master") }).toEqual({
        state: 36,
        city: 228,
        plan: 4,
        vehicle_variant: 650,
        inventory_master: 186,
      });
      expect(fresh.prepare("pragma foreign_key_check").all()).toEqual([]);
      expect(count("garage") + count("user")).toBe(0);
    });

    it("enforces foreign keys", () => {
      expect(() =>
        db.prepare("insert into branch (id, garage_id, code, name) values (?, ?, ?, ?)").run("bx", "missing", "BX", "Nowhere"),
      ).toThrow(/FOREIGN KEY/);
    });

    // drizzle-kit's SQLite `ALTER TABLE ... ADD ... REFERENCES` drops ON DELETE, so a column added
    // after 0000_init can lose its cascade or set null. Compare every foreign key with the snapshot.
    it("keeps each foreign key's ON DELETE from the schema", () => {
      const snapshots = readdirSync(path.join(migrationsDir, "meta")).filter((f) => f.endsWith("_snapshot.json")).sort();
      const snapshot = JSON.parse(readFileSync(path.join(migrationsDir, "meta", snapshots.at(-1)!), "utf8")) as {
        tables: Record<string, { foreignKeys: Record<string, { columnsFrom: string[]; onDelete?: string }> }>;
      };
      const mismatches: string[] = [];
      for (const [table, { foreignKeys }] of Object.entries(snapshot.tables)) {
        const actual = db.prepare(`pragma foreign_key_list(\`${table}\`)`).all() as { from: string; on_delete: string }[];
        for (const fk of Object.values(foreignKeys)) {
          const expected = (fk.onDelete ?? "no action").toUpperCase();
          const found = actual.find((a) => a.from === fk.columnsFrom[0])?.on_delete ?? "missing";
          if (found !== expected) mismatches.push(`${table}.${fk.columnsFrom[0]}: ${found}, expected ${expected}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  });
});
