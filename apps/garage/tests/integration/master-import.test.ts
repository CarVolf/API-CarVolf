import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { PlatformContext } from "@/server/auth/session";
import type { Tx } from "@/server/db/types";

vi.mock("next/cache", () => ({ updateTag: () => {}, revalidateTag: () => {}, cacheTag: () => {}, cacheLife: () => {} }));

const url = process.env.TEST_DATABASE_URL;

/** Thrown to roll a transaction back: every case imports for real, then undoes it. */
class Rollback extends Error {}

describe.skipIf(!url)("master import (integration, rolled back)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const userId = `mi-test-${Date.now().toString(36)}`;
  const ctx = { user: { id: userId, name: "Import Test", email: `${userId}@example.test` }, platform: { role: "super_admin", areas: [] } } as unknown as PlatformContext;

  let engine: typeof import("@/features/platform/masters/import-engine");
  let exporter: typeof import("@/features/platform/masters/import-export");
  let format: typeof import("@/features/platform/masters/import-format");
  let csv: typeof import("@/lib/csv");
  let kinds: readonly import("@/features/platform/masters/import-columns").MasterListKind[];

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Import Test", email: `${userId}@example.test` });
    engine = await import("@/features/platform/masters/import-engine");
    exporter = await import("@/features/platform/masters/import-export");
    format = await import("@/features/platform/masters/import-format");
    csv = await import("@/lib/csv");
    kinds = (await import("@/features/platform/masters/schemas")).DELETE_ALL_KINDS;
  });
  afterAll(async () => {
    await db.delete(schema.user).where(sql`${schema.user.id} = ${userId}`);
    await pool.end();
  });

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    try {
      await db.transaction(async (tx) => {
        await fn(tx as unknown as Tx);
        throw new Rollback();
      });
    } catch (err) {
      if (!(err instanceof Rollback)) throw err;
    }
  }

  /** The list's export, written to CSV and read back the way the browser reads a file. */
  async function exported(kind: (typeof kinds)[number]) {
    const { header, rows } = await exporter.masterExport(kind);
    return { grid: format.parseCsv(`﻿${csv.toCsv(header, rows)}`), rows: rows.length };
  }

  it("imports every list's own export back with nothing to change", async () => {
    for (const kind of kinds) {
      const { grid, rows } = await exported(kind);
      await inRollback(async (tx) => {
        const r = await engine.runImportIn(tx, ctx, kind, grid, { sync: false });
        expect({ kind, fileError: r.fileError, errors: r.errors.slice(0, 3) }).toEqual({ kind, fileError: undefined, errors: [] });
        expect({ kind, added: r.added, updated: r.updated, unchanged: r.unchanged }).toEqual({ kind, added: 0, updated: 0, unchanged: rows });
      });
    }
  });

  it("inventory: updates by part number, numbers blank rows in order, and reports bad cells", async () => {
    const { grid } = await exported("inventory");
    const [header, first] = grid;
    const col = (h: string) => header!.indexOf(h);
    const changed = [...first!];
    changed[col("Name")] = `${first![col("Name")]} (renamed)`;
    const blank = (name: string) => {
      const row = [...first!];
      row[col("Part Number")] = "";
      row[col("Name")] = name;
      row[col("Universal")] = "Yes";
      return row;
    };
    const wrong = [...blank("ZZ Wrong")];
    wrong[col("Category")] = "No Such Category";
    wrong[col("GST %")] = "17";
    await inRollback(async (tx) => {
      const preview = await engine.runImportIn(tx, ctx, "inventory", [header!, changed, blank("ZZ New One"), blank("ZZ New Two"), wrong], { sync: false });
      expect(preview.updated).toBe(1);
      expect(preview.added).toBe(2);
      expect(preview.errors).toEqual([{ row: 5, column: "Category", message: "No Such Category isn't a part category in the Parts Master." }]);
      expect(preview.notes.join(" ")).toMatch(/blank Part Number/);
      const numbers = (await tx.execute<{ n: string }>(sql`select part_number as n from inventory_master where name like 'ZZ New %' order by name`)).rows.map((r) => r.n);
      expect(numbers).toHaveLength(2);
      expect(new Set(numbers).size).toBe(2);
    });
  });

  it("reads Excel-style cells: GST 0.18, GST code 8, Yes/No, and the export's ' prefix", async () => {
    await inRollback(async (tx) => {
      const r = await engine.runImportIn(
        tx,
        ctx,
        "states",
        [
          ["name", "RTO code", "gst_code", "Union Territory"],
          ["ZZ Test State", "ZQ", "8", "no"],
        ],
        { sync: false },
      );
      // 08 is Rajasthan's GST code in the seed, so the padded value clashes with it.
      expect(r.errors[0]).toMatchObject({ row: 2, column: "GST Code" });
      const cats = await engine.runImportIn(tx, ctx, "partCategories", [["Name", "GST %"], ["'-ZZ Dash Category", "0.18"]], { sync: false });
      expect(cats).toMatchObject({ added: 1, errors: [] });
      const [row] = (await tx.execute<{ name: string; r: number }>(sql`select name, default_tax_rate as r from part_category_master where name like '%ZZ Dash%'`)).rows;
      expect({ name: row!.name, r: Number(row!.r) }).toEqual({ name: "-ZZ Dash Category", r: 1800 });
    });
  });

  it("refuses a file without a required column, and repeated rows", async () => {
    await inRollback(async (tx) => {
      const missing = await engine.runImportIn(tx, ctx, "cities", [["Name"], ["ZZ Town"]], { sync: false });
      expect(missing.fileError).toMatch(/State/);
      const dup = await engine.runImportIn(tx, ctx, "partBrands", [["Name"], ["ZZ Brand"], ["zz brand"]], { sync: false });
      expect(dup).toMatchObject({ added: 1, errors: [{ row: 3 }] });
    });
  });

  it("services: adds a category the master doesn't have", async () => {
    await inRollback(async (tx) => {
      const r = await engine.runImportIn(
        tx,
        ctx,
        "services",
        [
          ["Category", "Name", "Price", "Minutes", "GST %"],
          ["ZZ New Category", "ZZ Wash", "₹1,499.50", "45", "18%"],
        ],
        { sync: false },
      );
      expect(r).toMatchObject({ added: 1, errors: [] });
      expect(r.notes.join(" ")).toMatch(/ZZ New Category/);
      const [row] = (await tx.execute<{ p: string; m: number; t: number }>(sql`select default_price as p, default_minutes as m, tax_rate as t from service_master where name = 'ZZ Wash'`)).rows;
      expect({ p: Number(row!.p), m: Number(row!.m), t: Number(row!.t) }).toEqual({ p: 149950, m: 45, t: 1800 });
    });
  });
});
