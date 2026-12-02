import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableColumns, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "@bms-carvolf/database/schema";
import { ROOT, sourceFiles } from "./files";
import { scanSource } from "./tenant-scan";

const garageTables = new Set(
  Object.entries(schema)
    .filter(([, v]) => is(v, PgTable) && "garageId" in getTableColumns(v as PgTable))
    .map(([k]) => k),
);

describe("tenant scoping guardrail", () => {
  it("knows the garage-owned tables", () => {
    expect(garageTables.size).toBeGreaterThan(30);
    for (const t of ["customer", "vehicle", "job", "invoice", "payment", "gatePass", "stockLevel"]) expect(garageTables).toContain(t);
  });

  it("flags an unscoped query and accepts the scoped forms", () => {
    const src = `
      import { job, vehicle, plan, invoice, customer } from "@bms-carvolf/database/schema";
      import { inGarage } from "@bms-carvolf/database/scope";
      async function a(g: string, id: string) {
        await db.select().from(job).where(eq(job.id, id));
        await db.select().from(job).where(and(eq(job.garageId, g), eq(job.id, id)));
        await db.select().from(job).where(inGarage(job, g, eq(job.id, id)));
        await db.select().from(vehicle).innerJoin(job, eq(job.vehicleId, vehicle.id)).where(eq(job.garageId, g));
        const conds = [eq(job.garageId, g)];
        await db.select().from(job).where(and(...conds));
        await tx.update(job).set({ stage: "x" }).where(eq(job.id, id)); // tenant-scope: locked by lockJob above
        await db.select().from(plan);
        await db.delete(vehicle).where(eq(vehicle.id, id));
        const base = () => db.select().from(invoice);
        await base().where(eq(invoice.garageId, g));
        await rows(inGarage(customer, g));
      }
      function rows(where: SQL) {
        return db.select().from(customer).where(where);
      }
    `;
    const found = scanSource("fixture.ts", src, garageTables);
    expect(found.map((f) => `${f.op}:${f.table}:${f.line}`)).toEqual(["from:job:5", "delete:vehicle:13"]);
  });

  it("every query on a garage-owned table filters by garageId or says why not", () => {
    const findings = sourceFiles().flatMap((f) => scanSource(path.relative(ROOT, f), readFileSync(f, "utf8"), garageTables));
    const report = findings.map((f) => `${f.file}:${f.line} ${f.op}(${f.table}) ${f.snippet}`).join("\n");
    expect(findings, `Unscoped queries. Filter by garageId (inGarage/liveInGarage) or add "// tenant-scope: <reason>":\n${report}`).toEqual([]);
    // Parses every source file with the TypeScript compiler: seconds, and growing with the codebase.
  }, 60_000);
});
