import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { strFromU8, unzipSync } from "fflate";
import * as schema from "@bms-carvolf/database/schema";
import { buildFullCopy } from "@bms-carvolf/core/server/backup/full-copy";

/* Settings → Backups → Download Full Copy, against a real garage's rows. */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("full copy (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  let garageId = "";
  let otherId = "";

  beforeAll(async () => {
    const [g] = await db.insert(schema.garage).values({ code: `FC${stamp}`, name: "Full Copy Garage" }).returning();
    garageId = g!.id;
    const [o] = await db.insert(schema.garage).values({ code: `FO${stamp}`, name: "Other Garage" }).returning();
    otherId = o!.id;
    for (const [id, phone, name] of [[garageId, "+919829012345", "Ravi Sharma"], [otherId, "+919829099999", "Someone Else"]] as const) {
      const [c] = await db.insert(schema.customer).values({ garageId: id, code: "CU-0001", name, phone }).returning();
      await db.insert(schema.vehicle).values({ garageId: id, customerId: c!.id, make: "Maruti Suzuki", model: "Swift", registrationNo: `RJ-14-CB-${stamp.slice(-4)}`, registrationKey: `RJ14CB${stamp}${id.slice(0, 4)}`, qrToken: `qr-secret-${id}` });
    }
    await db.insert(schema.garageSetting).values({ garageId, key: "attendance", value: { token: "attendance-secret" } });
  });

  afterAll(async () => {
    for (const id of [garageId, otherId]) if (id) await db.delete(schema.garage).where(eq(schema.garage.id, id));
    await pool.end();
  });

  it("holds this garage's rows only, without tokens, as an Excel workbook", async () => {
    const copy = await buildFullCopy(garageId);
    if (process.env.FULL_COPY_OUT) writeFileSync(process.env.FULL_COPY_OUT, copy.file);
    expect(copy.fileName).toMatch(new RegExp(`^carvolf-fc${stamp}-full-copy-\\d{4}-\\d{2}-\\d{2}-\\d{4}\\.xlsx$`));
    const files = unzipSync(copy.file);
    const all = Object.entries(files)
      .filter(([k]) => k.startsWith("xl/worksheets/"))
      .map(([, v]) => strFromU8(v))
      .join("\n");
    expect(all).toContain("Ravi Sharma");
    expect(all).not.toContain("Someone Else");
    expect(all).not.toContain("qr-secret");
    expect(all).not.toContain("attendance-secret");
    expect(strFromU8(files["xl/workbook.xml"]!)).toContain('name="About"');
    expect(copy.rows).toBeGreaterThanOrEqual(3);
  });
});
