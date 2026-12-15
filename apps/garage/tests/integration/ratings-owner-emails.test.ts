import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

const url = process.env.TEST_DATABASE_URL;

// The rating page reads CarVolf's brand assets through "use cache", which needs a Next.js server.
vi.mock("@bms-carvolf/core/features/platform/branding/queries", () => ({ getBrandAssets: async () => ({}) }));

/*
 * Customer ratings (link, mobile check, one rating per visit) and who CarVolf's owner emails
 * reach (Garage Admins only; offers skip garages that unsubscribed).
 */
describe.skipIf(!url)("ratings and owner emails (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString(36);
  let garageId = "";
  let jobId = "";
  let openJobId = "";
  let lateJobId = "";

  beforeAll(async () => {
    const [g] = await db.insert(schema.garage).values({ code: `RT${stamp.toUpperCase()}`, name: `ZZ Rating Garage ${stamp}`, status: "active" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "T1", name: "Main" }).returning();
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ritu Mittal", phone: "+919836232582" }).returning();
    const [v] = await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, make: "Kia", model: "Seltos", registrationNo: "RJ-14-LN-1352", registrationKey: `RJ14LN${stamp}`, qrToken: `qr-rt-${stamp}` }).returning();
    const [done] = await db.insert(schema.job).values({ garageId, branchId: b!.id, jobNumber: `RT_${stamp}_1`, customerId: c!.id, vehicleId: v!.id, stage: "delivered" }).returning();
    const [open] = await db.insert(schema.job).values({ garageId, branchId: b!.id, jobNumber: `RT_${stamp}_2`, customerId: c!.id, vehicleId: v!.id, stage: "in_service" }).returning();
    jobId = done!.id;
    openJobId = open!.id;
    const [late] = await db.insert(schema.job).values({ garageId, branchId: b!.id, jobNumber: `RT_${stamp}_3`, customerId: c!.id, vehicleId: v!.id, stage: "delivered" }).returning();
    lateJobId = late!.id;

    const [admin, tech] = await db
      .insert(schema.role)
      .values([
        { garageId, key: "garage_admin", name: "Garage Admin", permissions: {} },
        { garageId, key: "technician", name: "Technician", permissions: {} },
      ])
      .returning();
    await db.insert(schema.staff).values([
      { garageId, employeeCode: "E1", name: "Owner One", email: `owner-${stamp}@example.in`, phone: "+919800000001", roleId: admin!.id, status: "active" },
      { garageId, employeeCode: "E2", name: "Tech Two", email: `tech-${stamp}@example.in`, phone: "+919800000002", roleId: tech!.id, status: "active" },
    ]);
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.job).where(eq(schema.job.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("makes one rating link per finished visit; the mobile's last 4 digits confirm the rating, once", async () => {
    const { ratingLinkFor, saveRating, garageRatingStats } = await import("@bms-carvolf/core/features/ratings/service");
    expect(await ratingLinkFor(garageId, openJobId)).toBeNull(); // still in service

    const first = await ratingLinkFor(garageId, jobId);
    const again = await ratingLinkFor(garageId, jobId);
    expect(first?.url).toMatch(/\/r\/[A-Za-z0-9_-]{20,40}$/);
    expect(again?.url).toBe(first?.url);
    const token = first!.url.split("/r/")[1]!;

    expect(await saveRating(token, { phoneLast4: "0000", serviceRating: 5, garageRating: 4, comment: null })).toBe("wrong_phone");
    expect(await saveRating(token, { phoneLast4: "2582", serviceRating: 5, garageRating: 4, comment: "Quick and clear." })).toBe("saved");
    expect(await saveRating(token, { phoneLast4: "2582", serviceRating: 1, garageRating: 1, comment: null })).toBe("already");
    expect(await saveRating("x".repeat(24), { phoneLast4: "2582", serviceRating: 5, garageRating: 5, comment: null })).toBe("not_found");

    expect(await garageRatingStats(garageId, null)).toEqual({ average: 4, count: 1 });
  });

  it("closes a rating link after a day or 10 wrong mobile numbers; sharing again gives a new link (F-18)", async () => {
    const { ratingLinkFor, ratingPage, saveRating, RATING_MAX_WRONG } = await import("@bms-carvolf/core/features/ratings/service");
    const tokenOf = (url: string) => new URL(url).pathname.split("/").pop()!;
    const rating = (phoneLast4: string) => ({ phoneLast4, serviceRating: 4, garageRating: 4, comment: null });
    const row = async () => (await db.select().from(schema.jobRating).where(eq(schema.jobRating.jobId, lateJobId)))[0]!;

    const first = tokenOf((await ratingLinkFor(garageId, lateJobId))!.url);
    const made = await row();
    const hours = (made.expiresAt!.getTime() - made.createdAt.getTime()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThan(24.1);

    // Ten wrong answers lock it; the right one is then refused too.
    for (let i = 0; i < RATING_MAX_WRONG; i++) expect(await saveRating(first, rating("0000"))).toBe("wrong_phone");
    expect(await saveRating(first, rating("2582"))).toBe("closed");
    expect((await ratingPage(first))?.closed).toBe(true);

    // Sharing again: a new token, a fresh day, the count reset; the old token is gone.
    const second = tokenOf((await ratingLinkFor(garageId, lateJobId))!.url);
    expect(second).not.toBe(first);
    expect(await saveRating(first, rating("2582"))).toBe("not_found");
    expect((await row()).wrongAttempts).toBe(0);
    expect((await ratingPage(second))?.closed).toBe(false);
    // An open link is shared as it is.
    expect(tokenOf((await ratingLinkFor(garageId, lateJobId))!.url)).toBe(second);

    // Past its day (and a link from before expiry existed): closed.
    await db.update(schema.jobRating).set({ expiresAt: new Date(Date.now() - 60_000) }).where(eq(schema.jobRating.jobId, lateJobId));
    expect(await saveRating(second, rating("2582"))).toBe("closed");
    await db.update(schema.jobRating).set({ expiresAt: null }).where(eq(schema.jobRating.jobId, lateJobId));
    expect(await saveRating(second, rating("2582"))).toBe("closed");

    // An archived garage's links stop working.
    const third = tokenOf((await ratingLinkFor(garageId, lateJobId))!.url);
    await db.update(schema.garage).set({ deletedAt: new Date() }).where(eq(schema.garage.id, garageId));
    try {
      expect(await ratingPage(third)).toBeNull();
      expect(await saveRating(third, rating("2582"))).toBe("not_found");
    } finally {
      await db.update(schema.garage).set({ deletedAt: null }).where(eq(schema.garage.id, garageId));
    }
    expect(await saveRating(third, rating("2582"))).toBe("saved");
  });

  it("owner emails reach Garage Admins only; offers skip garages that unsubscribed", async () => {
    const { ownerRecipients, MARKETING_KEY } = await import("@bms-carvolf/core/features/platform/owner-emails/service");
    const audience = { type: "garages" as const, garageIds: [garageId], statuses: [], planIds: [] };
    const people = await ownerRecipients(audience, { offer: true });
    expect(people.map((p) => p.name)).toEqual(["Owner One"]);

    await db.insert(schema.garageSetting).values({ garageId, key: MARKETING_KEY, value: { optOut: true } });
    expect(await ownerRecipients(audience, { offer: true })).toHaveLength(0);
    expect(await ownerRecipients(audience, { offer: false })).toHaveLength(1); // updates still go

    const { unsubscribeUrl, validUnsubscribe } = await import("@bms-carvolf/core/server/email/unsubscribe");
    const u = new URL(unsubscribeUrl(garageId));
    expect(validUnsubscribe(garageId, u.searchParams.get("s")!)).toBe(true);
    expect(validUnsubscribe(garageId, "forged-signature-forged-signatur")).toBe(false);
  });
});
