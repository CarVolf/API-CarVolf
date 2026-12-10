import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

const url = process.env.TEST_DATABASE_URL;

// Console actions call assertPlatform; the test decides who is signed in (same rules as the DAL).
const auth = vi.hoisted(() => ({ ctx: null as null | { user: { id: string; name: string; email: string }; platform: { role: "super_admin" | "admin"; areas: string[] } | null } }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {
    constructor(message = "You don't have permission to do that.") {
      super(message);
      this.name = "ForbiddenError";
    }
  }
  return {
    ForbiddenError,
    assertPlatform: async (area?: string, opts: { superAdmin?: boolean } = {}) => {
      const ctx = auth.ctx;
      if (!ctx?.platform) throw new ForbiddenError();
      if (area && !ctx.platform.areas.includes(area)) throw new ForbiddenError();
      if (opts.superAdmin && ctx.platform.role !== "super_admin") throw new ForbiddenError("Only a Super Admin can do that.");
      return ctx;
    },
  };
});

describe.skipIf(!url)("platform approvals (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const ownerId = `apr-owner-${stamp}`;
  const adminId = `apr-admin-${stamp}`;
  let garageId = "";
  let branchId = "";

  let actions: typeof import("@bms-carvolf/core/features/platform/approvals/actions");
  let changes: typeof import("@bms-carvolf/core/features/settings/change-requests");
  let queries: typeof import("@bms-carvolf/core/features/platform/approvals/queries");

  const VALID = "27AAPFU0939F1ZV";
  const VALID_2 = "29AAGCB7383J1Z4"; // checksum-valid
  const superAdmin = () => ({ user: { id: adminId, name: "Neha CarVolf", email: `${adminId}@example.test` }, platform: { role: "super_admin" as const, areas: ["garages", "approvals", "plans", "features"] } });

  /** File a request the way the garage's Branch screen does. */
  async function file(field: "gstin" | "address", current: unknown, requested: unknown) {
    const ctx = {
      user: { id: ownerId, name: "Ravi Sharma", email: `${ownerId}@example.test` },
      garage: { id: garageId, name: "Sharma Motors", code: `APR${stamp}`, status: "active" },
      staff: { id: "00000000-0000-7000-8000-000000000000", name: "Ravi Sharma", roleKey: "garage_admin", roleName: "Garage Admin" },
    };
    await db.transaction((tx) =>
      changes.fileChangeRequest(tx, ctx as never, { entityType: "branch", entityId: branchId, field, label: field, currentValue: current, requestedValue: requested }),
    );
    const [row] = await db
      .select()
      .from(schema.garageChangeRequest)
      .where(and(eq(schema.garageChangeRequest.entityId, branchId), eq(schema.garageChangeRequest.field, field), eq(schema.garageChangeRequest.status, "pending")));
    return row!;
  }
  const branchRow = async () => (await db.select().from(schema.branch).where(eq(schema.branch.id, branchId)))[0]!;
  const request = async (id: string) => (await db.select().from(schema.garageChangeRequest).where(eq(schema.garageChangeRequest.id, id)))[0]!;

  beforeAll(async () => {
    actions = await import("@bms-carvolf/core/features/platform/approvals/actions");
    changes = await import("@bms-carvolf/core/features/settings/change-requests");
    queries = await import("@bms-carvolf/core/features/platform/approvals/queries");
    await db.insert(schema.user).values([
      { id: ownerId, name: "Ravi Sharma", email: `${ownerId}@example.test` },
      { id: adminId, name: "Neha CarVolf", email: `${adminId}@example.test` },
    ]);
    const [g] = await db.insert(schema.garage).values({ code: `APR${stamp}`, name: "Sharma Motors", status: "active" }).returning();
    garageId = g!.id;
    const [b] = await db.insert(schema.branch).values({ garageId, code: "B1", name: "Baner", isPrimary: true }).returning();
    branchId = b!.id;
  });

  const planIds: string[] = [];

  afterAll(async () => {
    if (garageId) await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    for (const id of planIds) await db.delete(schema.plan).where(eq(schema.plan.id, id));
    await db.delete(schema.user).where(eq(schema.user.id, ownerId));
    await db.delete(schema.user).where(eq(schema.user.id, adminId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("refuses people outside the console and Admins without the area", async () => {
    const req = await file("gstin", null, VALID);
    auth.ctx = { user: { id: ownerId, name: "Ravi Sharma", email: "x@example.test" }, platform: null };
    expect(await actions.approveChangeRequestAction(req.id, {})).toMatchObject({ ok: false });
    auth.ctx = { ...superAdmin(), platform: { role: "admin", areas: ["garages"] } };
    expect(await actions.rejectChangeRequestAction(req.id, { note: "Not mine to decide" })).toMatchObject({ ok: false });
    expect((await request(req.id)).status).toBe("pending");
    expect((await branchRow()).gstin).toBeNull();
  });

  it("approving a branch GSTIN request updates the branch, closes the request and logs it for the garage", async () => {
    auth.ctx = superAdmin();
    const [req] = await db.select().from(schema.garageChangeRequest).where(and(eq(schema.garageChangeRequest.entityId, branchId), eq(schema.garageChangeRequest.status, "pending")));
    const list = await queries.listApprovals("pending", 1, 25);
    const card = list.rows.find((r) => r.id === req!.id)!;
    expect(card).toMatchObject({ label: "Branch GSTIN", branchName: "Baner", stale: false, invalid: null, requested: { text: "27 AAPFU 0939F 1ZV", mono: true } });

    const r = await actions.approveChangeRequestAction(req!.id, { note: "Checked on the GST portal" });
    expect(r).toMatchObject({ ok: true });
    expect((await branchRow()).gstin).toBe(VALID);
    const closed = await request(req!.id);
    expect(closed).toMatchObject({ status: "approved", reviewedBy: adminId, reviewNote: "Checked on the GST portal" });
    expect(closed.reviewedAt).toBeInstanceOf(Date);
    const trail = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.entityId, req!.id), eq(schema.activityLog.action, "approve")));
    expect(trail).toHaveLength(1);
    expect(trail[0]!.summary).toContain("Branch GSTIN");

    // A second approval of the same request is refused.
    expect(await actions.approveChangeRequestAction(req!.id, {})).toMatchObject({ ok: false, message: "This request was already approved." });
  });

  it("rejecting needs a note and keeps the old value", async () => {
    auth.ctx = superAdmin();
    const req = await file("gstin", VALID, VALID_2);
    expect(await actions.rejectChangeRequestAction(req.id, { note: "" })).toMatchObject({ ok: false });
    expect((await request(req.id)).status).toBe("pending");
    expect(await actions.rejectChangeRequestAction(req.id, { note: "GSTIN belongs to another firm" })).toMatchObject({ ok: true });
    expect(await request(req.id)).toMatchObject({ status: "rejected", reviewedBy: adminId, reviewNote: "GSTIN belongs to another firm" });
    expect((await branchRow()).gstin).toBe(VALID);
  });

  it("keeps an optional supporting file with the decision, checked and served only from the console", async () => {
    auth.ctx = superAdmin();
    const pdf = new File([new TextEncoder().encode("%PDF-1.7\n% GST certificate\n")], "../GST certificate.pdf", { type: "application/pdf" });
    const fake = new File([new TextEncoder().encode("not a pdf")], "cert.pdf", { type: "application/pdf" });
    const withFile = (f: File) => {
      const form = new FormData();
      form.set("file", f);
      return form;
    };

    const req = await file("gstin", VALID, VALID_2);
    expect(await actions.rejectChangeRequestAction(req.id, { note: "GSTIN belongs to another firm" }, withFile(fake))).toMatchObject({ ok: false, fieldErrors: { file: [expect.stringMatching(/valid PDF/)] } });
    expect((await request(req.id)).status).toBe("pending"); // nothing applied
    expect(await actions.rejectChangeRequestAction(req.id, { note: "GSTIN belongs to another firm" }, withFile(pdf))).toMatchObject({ ok: true });
    const [stored] = await db.select().from(schema.changeRequestFile).where(eq(schema.changeRequestFile.requestId, req.id));
    expect(stored).toMatchObject({ garageId, fileName: "GST certificate.pdf", contentType: "application/pdf", uploadedBy: adminId }); // path stripped
    expect(Buffer.from(stored!.data).toString()).toMatch(/^%PDF-/);

    // Listed with the decision (name and size only).
    const q = await import("@bms-carvolf/core/features/platform/approvals/queries");
    const { rows } = await q.listApprovals("rejected", 1, 50);
    expect(rows.find((r) => r.id === req.id)?.file).toEqual({ name: "GST certificate.pdf", size: stored!.size });

    // The no-file path still works.
    const plain = await file("gstin", VALID, VALID_2);
    expect(await actions.rejectChangeRequestAction(plain.id, { note: "Duplicate request" })).toMatchObject({ ok: true });
    expect(await db.select().from(schema.changeRequestFile).where(eq(schema.changeRequestFile.requestId, plain.id))).toHaveLength(0);
  });

  it("refuses to apply a requested GSTIN that fails the checksum", async () => {
    auth.ctx = superAdmin();
    // Inserted directly: the garage form would never file it, but stored data can be wrong.
    const [req] = await db
      .insert(schema.garageChangeRequest)
      .values({ garageId, entityType: "branch", entityId: branchId, field: "gstin", currentValue: VALID, requestedValue: "27AAPFU0939F1ZA", requestedBy: ownerId })
      .returning();
    const card = (await queries.listApprovals("pending", 1, 25)).rows.find((r) => r.id === req!.id)!;
    expect(card.invalid).toMatch(/not valid/);
    const r = await actions.approveChangeRequestAction(req!.id, {});
    expect(r).toMatchObject({ ok: false });
    expect((await request(req!.id)).status).toBe("pending");
    expect((await branchRow()).gstin).toBe(VALID);
    await actions.rejectChangeRequestAction(req!.id, { note: "Invalid GSTIN" });
  });

  it("needs an explicit approve when the value changed after filing", async () => {
    auth.ctx = superAdmin();
    const req = await file("gstin", VALID, VALID_2);
    await db.update(schema.branch).set({ gstin: null }).where(eq(schema.branch.id, branchId));
    const card = (await queries.listApprovals("pending", 1, 25)).rows.find((r) => r.id === req.id)!;
    expect(card).toMatchObject({ stale: true, current: { empty: true } });

    const first = await actions.approveChangeRequestAction(req.id, {});
    expect(first).toMatchObject({ ok: false, fieldErrors: { stale: [expect.any(String)] } });
    expect((await branchRow()).gstin).toBeNull();
    expect(await actions.approveChangeRequestAction(req.id, { acknowledgeStale: true })).toMatchObject({ ok: true });
    expect((await branchRow()).gstin).toBe(VALID_2);
  });

  it("applies a registered address change to the branch columns", async () => {
    auth.ctx = superAdmin();
    const before = { addressLine1: null, addressLine2: null, stateId: null, cityId: null, pincode: null };
    const req = await file("address", before, { ...before, addressLine1: "Plot 14, Baner Road", pincode: "411045" });
    expect(await actions.approveChangeRequestAction(req.id, {})).toMatchObject({ ok: true });
    expect(await branchRow()).toMatchObject({ addressLine1: "Plot 14, Baner Road", pincode: "411045" });
  });

  it("approves a plan upgrade request through the subscription service", async () => {
    auth.ctx = superAdmin();
    const [starter, growth] = await db
      .insert(schema.plan)
      .values([
        { code: `apr_s_${stamp}`, name: "Starter Test", priceMonthly: 999_00, priceYearly: 833_00, isPublic: false },
        { code: `apr_g_${stamp}`, name: "Growth Test", priceMonthly: 2999_00, priceYearly: 2490_00, isPublic: false },
      ])
      .returning();
    planIds.push(starter!.id, growth!.id);
    const now = new Date();
    await db.insert(schema.garageSubscription).values({ garageId, planId: starter!.id, cycle: "monthly", status: "active", price: 999_00, currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 30 * 864e5) });
    // Filed the way the garage's Subscription page files an upgrade.
    const [req] = await db
      .insert(schema.garageChangeRequest)
      .values({
        garageId,
        entityType: "subscription",
        entityId: garageId,
        field: "plan",
        currentValue: { planId: starter!.id, planName: "Starter Test", cycle: "monthly" },
        requestedValue: { planId: growth!.id, planName: "Growth Test", cycle: "yearly" },
        requestedBy: ownerId,
      })
      .returning();
    const card = (await queries.listApprovals("pending", 1, 25)).rows.find((r) => r.id === req!.id)!;
    expect(card).toMatchObject({ type: "Plan Upgrade", current: { text: "Starter Test · Monthly" }, requested: { text: "Growth Test · Yearly" }, stale: false });

    expect(await actions.approveChangeRequestAction(req!.id, {})).toMatchObject({ ok: true });
    const live = await db
      .select()
      .from(schema.garageSubscription)
      .where(and(eq(schema.garageSubscription.garageId, garageId), inArray(schema.garageSubscription.status, ["trialing", "active", "past_due"])));
    expect(live).toHaveLength(1);
    expect(live[0]).toMatchObject({ planId: growth!.id, cycle: "yearly" });
    expect((await request(req!.id)).status).toBe("approved");
  });
});
