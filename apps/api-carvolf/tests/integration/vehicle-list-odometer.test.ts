import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import type { GarageContext } from "@bms-carvolf/core/server/auth/session";

/* The Vehicles list's query against the test database: each row carries its own odometer reading. */
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined }));

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("vehicle list odometer (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  let garageId = "";

  beforeAll(async () => {
    garageId = (await db.insert(schema.garage).values({ code: `VO${stamp}`, name: "Odometer Garage", status: "active" }).returning())[0]!.id;
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    const add = (n: string, odometerKm: number | null) =>
      db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Maruti", model: "Swift", registrationNo: n, registrationKey: n, qrToken: `qr-${n}-${stamp}`, odometerKm });
    await add("MH12VO1000", 67897);
    await add("MH12VO2000", null);
  });

  afterAll(async () => {
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await pool.end();
  });

  it("returns each vehicle's reading, or null without one, in every form of the query", async () => {
    const { listVehicles } = await import("@bms-carvolf/core/features/vehicles/queries");
    const scope = { garage: { id: garageId } } as unknown as GarageContext;
    const base = { page: 1, size: 25, sort: { field: "registration", dir: "asc" as const } };
    const read = async (...args: Parameters<typeof listVehicles>) => (await listVehicles(...args)).rows.map((r) => [r.registrationNo, r.odometerKm]);
    const all = [["MH12VO1000", 67897], ["MH12VO2000", null]];
    expect(await read(base as never, {}, scope)).toEqual(all);
    // The status filter and the service sort join extra subqueries.
    expect(await read(base as never, { status: "active" }, scope)).toEqual(all);
    expect((await read({ ...base, sort: { field: "service", dir: "asc" } } as never, {}, scope)).sort()).toEqual(all);
  });
});
