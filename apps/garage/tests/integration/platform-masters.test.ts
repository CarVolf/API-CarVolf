import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

const url = process.env.TEST_DATABASE_URL;

// The console guard and cache tags: the test decides who is signed in.
const h = vi.hoisted(() => ({ ctx: null as unknown, tags: [] as string[] }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {
    constructor(message = "You don't have permission to do that.") {
      super(message);
      this.name = "ForbiddenError";
    }
  }
  const guard = async (area?: string, opts: { superAdmin?: boolean } = {}) => {
    const ctx = h.ctx as { platform: { role: string; areas: string[] } } | null;
    if (!ctx?.platform) throw new ForbiddenError();
    if (area && !ctx.platform.areas.includes(area)) throw new ForbiddenError();
    if (opts.superAdmin && ctx.platform.role !== "super_admin") throw new ForbiddenError("Only a Super Admin can do that.");
    return ctx;
  };
  return { ForbiddenError, assertPlatform: guard, requirePlatform: guard };
});
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => h.tags.push(tag),
  revalidateTag: (tag: string) => h.tags.push(tag),
  cacheTag: () => {},
  cacheLife: () => {},
}));

const ALL_MASTERS = ["vehicle_master", "service_master", "locations", "parts_master"];

describe.skipIf(!url)("platform masters (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 2 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString(36);
  const userId = `pm-test-${stamp}`;
  const T = (s: string) => `ZZ ${s} ${stamp}`; // test-owned names, easy to clean up
  const created = { garages: [] as string[], plans: [] as string[] };

  let vehicles: typeof import("@bms-carvolf/core/features/platform/masters/vehicle-actions");
  let services: typeof import("@bms-carvolf/core/features/platform/masters/service-actions");
  let locations: typeof import("@bms-carvolf/core/features/platform/masters/location-actions");
  let parts: typeof import("@bms-carvolf/core/features/platform/masters/parts-actions");

  const signIn = (areas = ALL_MASTERS, role: "admin" | "super_admin" = "admin") => {
    h.ctx = { user: { id: userId, name: "Test Console Admin", email: `${userId}@example.test` }, platform: { role, areas }, garage: null, staff: null };
  };

  async function newGarage(label: string) {
    const [g] = await db.insert(schema.garage).values({ code: `PM${stamp.toUpperCase()}${created.garages.length}`, name: T(label) }).returning({ id: schema.garage.id });
    created.garages.push(g!.id);
    return g!.id;
  }

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Test Console Admin", email: `${userId}@example.test` });
    vehicles = await import("@bms-carvolf/core/features/platform/masters/vehicle-actions");
    services = await import("@bms-carvolf/core/features/platform/masters/service-actions");
    locations = await import("@bms-carvolf/core/features/platform/masters/location-actions");
    parts = await import("@bms-carvolf/core/features/platform/masters/parts-actions");
  });

  afterAll(async () => {
    if (created.garages.length) await db.delete(schema.garage).where(inArray(schema.garage.id, created.garages));
    if (created.plans.length) await db.delete(schema.plan).where(inArray(schema.plan.id, created.plans));
    await db.delete(schema.serviceMaster).where(like(schema.serviceMaster.name, `ZZ % ${stamp}`));
    await db.delete(schema.serviceCategory).where(like(schema.serviceCategory.name, `ZZ % ${stamp}`));
    const makes = await db.select({ id: schema.vehicleMake.id }).from(schema.vehicleMake).where(like(schema.vehicleMake.name, `ZZ % ${stamp}`));
    if (makes.length) {
      const models = await db.select({ id: schema.vehicleModel.id }).from(schema.vehicleModel).where(inArray(schema.vehicleModel.makeId, makes.map((m) => m.id)));
      if (models.length) await db.delete(schema.vehicleVariant).where(inArray(schema.vehicleVariant.modelId, models.map((m) => m.id)));
      await db.delete(schema.vehicleModel).where(inArray(schema.vehicleModel.makeId, makes.map((m) => m.id)));
      await db.delete(schema.vehicleMake).where(inArray(schema.vehicleMake.id, makes.map((m) => m.id)));
    }
    const states = await db.select({ id: schema.state.id }).from(schema.state).where(like(schema.state.name, `ZZ % ${stamp}`));
    if (states.length) {
      await db.delete(schema.city).where(inArray(schema.city.stateId, states.map((s) => s.id)));
      await db.delete(schema.state).where(inArray(schema.state.id, states.map((s) => s.id)));
    }
    await db.delete(schema.partBrandMaster).where(like(schema.partBrandMaster.name, `ZZ % ${stamp}`));
    await db.delete(schema.partCategoryMaster).where(like(schema.partCategoryMaster.name, `ZZ % ${stamp}`));
    await db.delete(schema.activityLog).where(eq(schema.activityLog.actorId, userId));
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
  });

  it("refuses callers without the area", async () => {
    signIn(["garages"]);
    const r = await vehicles.saveMake(null, { name: T("Refused"), segment: "mass_market", country: "", status: "active" });
    expect(r).toEqual({ ok: false, message: "You don't have permission to do that." });
    h.ctx = null;
    expect((await parts.savePartBrand(null, { name: T("Nobody"), isOem: false })).ok).toBe(false);
    const [row] = await db.select().from(schema.vehicleMake).where(eq(schema.vehicleMake.name, T("Refused")));
    expect(row).toBeUndefined();
  });

  it("creates makes, models and variants with case-insensitive uniqueness per parent, audits and expires the garage cache", async () => {
    signIn();
    h.tags = [];
    const make = await vehicles.saveMake(null, { name: T("Motors"), segment: "premium", country: "India", status: "active" });
    expect(make.ok).toBe(true);
    const makeId = make.ok ? make.data.id : "";
    expect(h.tags).toContain("master:vehicles");

    const dupMake = await vehicles.saveMake(null, { name: T("motors").replace("ZZ motors", "zz MOTORS"), segment: "premium", country: "", status: "active" });
    expect(dupMake.ok).toBe(false);
    if (!dupMake.ok) expect(dupMake.fieldErrors?.name?.[0]).toMatch(/already in the master/);

    const other = await vehicles.saveMake(null, { name: T("Other Motors"), segment: "ev", country: "", status: "active" });
    const otherId = other.ok ? other.data.id : "";

    const model = await vehicles.saveModel(null, { makeId, name: "Swift", bodyType: "hatchback", launchYear: "2024", status: "active" });
    expect(model.ok).toBe(true);
    const modelId = model.ok ? model.data.id : "";
    const dupModel = await vehicles.saveModel(null, { makeId, name: "SWIFT", bodyType: "", launchYear: "", status: "active" });
    expect(dupModel.ok).toBe(false);
    // Same name under a different manufacturer is fine.
    expect((await vehicles.saveModel(null, { makeId: otherId, name: "Swift", bodyType: "", launchYear: "", status: "upcoming" })).ok).toBe(true);

    const v1 = await vehicles.saveVariant(null, { modelId, name: "VXi", fuel: "petrol", transmission: "manual", engineCc: "1197", status: "active" });
    expect(v1.ok).toBe(true);
    expect((await vehicles.saveVariant(null, { modelId, name: "vxi", fuel: "petrol", transmission: "manual", engineCc: "", status: "active" })).ok).toBe(false);
    // Same trim name with another fuel is a different variant.
    expect((await vehicles.saveVariant(null, { modelId, name: "VXi", fuel: "cng", transmission: "manual", engineCc: "", status: "active" })).ok).toBe(true);

    const logs = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.actorId, userId), eq(schema.activityLog.entityId, makeId)));
    expect(logs.map((l) => l.action)).toContain("create");
    expect(logs[0]!.garageId).toBeNull();

    // Edits are audited with only the changed fields.
    expect((await vehicles.saveMake(makeId, { name: T("Motors"), segment: "luxury", country: "India", status: "active" })).ok).toBe(true);
    const [upd] = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.entityId, makeId), eq(schema.activityLog.action, "update")));
    expect(upd!.before).toEqual({ segment: "premium" });
    expect(upd!.after).toEqual({ segment: "luxury" });
  });

  it("refuses to delete masters in use and deletes unused ones", async () => {
    signIn();
    const [make] = await db.select().from(schema.vehicleMake).where(eq(schema.vehicleMake.name, T("Motors")));
    const [model] = await db.select().from(schema.vehicleModel).where(and(eq(schema.vehicleModel.makeId, make!.id), eq(schema.vehicleModel.name, "Swift")));
    const [variant] = await db
      .select()
      .from(schema.vehicleVariant)
      .where(and(eq(schema.vehicleVariant.modelId, model!.id), eq(schema.vehicleVariant.fuel, "petrol")));

    // A garage vehicle linked to a variant keeps the variant, its model and its make alive.
    const garageId = await newGarage("Masters Garage");
    const [c] = await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" }).returning();
    await db.insert(schema.vehicle).values({ garageId, customerId: c!.id, variantId: variant!.id, make: "Test", model: "Swift", registrationNo: "RJ-14-CB-7781", registrationKey: `RJ14CB${stamp}`, qrToken: `qr-pm-${stamp}` });
    const blockedMake = await vehicles.deleteMake(make!.id);
    expect(blockedMake).toMatchObject({ ok: false, message: expect.stringMatching(/1 vehicle across garages use its models\. Set it to Inactive/) });
    const blockedModel = await vehicles.deleteModel(model!.id);
    expect(blockedModel).toMatchObject({ ok: false, message: expect.stringMatching(/1 vehicle across garages use its variants/) });
    const blockedVariant = await vehicles.deleteVariant(variant!.id);
    expect(blockedVariant.ok).toBe(false);
    if (!blockedVariant.ok) expect(blockedVariant.message).toMatch(/1 vehicle across garages/);

    // Deactivating is always allowed.
    expect((await vehicles.saveVariant(variant!.id, { modelId: model!.id, name: "VXi", fuel: "petrol", transmission: "manual", engineCc: "1197", status: "inactive" })).ok).toBe(true);

    const [cng] = await db.select().from(schema.vehicleVariant).where(and(eq(schema.vehicleVariant.modelId, model!.id), eq(schema.vehicleVariant.fuel, "cng")));
    expect((await vehicles.deleteVariant(cng!.id)).ok).toBe(true);
    const deleted = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.entityId, cng!.id), eq(schema.activityLog.action, "delete")));
    expect(deleted).toHaveLength(1);

    // Nothing in a garage uses this make: it goes with its models and variants, in one audited delete.
    const [spare] = await db.insert(schema.vehicleMake).values({ name: T("Spare Motors"), segment: "mass_market" }).returning();
    const [m1] = await db.insert(schema.vehicleModel).values({ makeId: spare!.id, name: "Alto" }).returning();
    await db.insert(schema.vehicleModel).values({ makeId: spare!.id, name: "Celerio" });
    await db.insert(schema.vehicleVariant).values([{ modelId: m1!.id, name: "LXi", fuel: "petrol", transmission: "manual" }, { modelId: m1!.id, name: "VXi", fuel: "petrol", transmission: "manual" }]);
    const gone = await vehicles.deleteMake(spare!.id);
    expect(gone).toMatchObject({ ok: true, message: `Deleted ${T("Spare Motors")} with 2 models and 2 variants.` });
    expect(await db.select().from(schema.vehicleModel).where(eq(schema.vehicleModel.makeId, spare!.id))).toHaveLength(0);
    expect(await db.select().from(schema.vehicleVariant).where(eq(schema.vehicleVariant.modelId, m1!.id))).toHaveLength(0);
    const [audit] = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.entityId, spare!.id), eq(schema.activityLog.action, "delete")));
    expect(audit!.summary).toBe(`Deleted manufacturer ${T("Spare Motors")} with 2 models and 2 variants`);
  });

  it("appends new categories and reorders them with up/down", async () => {
    signIn();
    const ids: string[] = [];
    for (const n of ["Alpha", "Bravo", "Charlie"]) {
      const r = await services.saveServiceCategory(null, { name: T(n) });
      expect(r.ok).toBe(true);
      if (r.ok) ids.push(r.data.id);
    }
    expect((await services.saveServiceCategory(null, { name: T("alpha").replace("ZZ alpha", "zz ALPHA") })).ok).toBe(false);

    const order = async () => {
      const rows = await db.select({ id: schema.serviceCategory.id, sortOrder: schema.serviceCategory.sortOrder }).from(schema.serviceCategory);
      return rows.filter((r) => ids.includes(r.id)).sort((a, b) => a.sortOrder - b.sortOrder).map((r) => r.id);
    };
    expect(await order()).toEqual(ids);

    expect((await services.moveServiceCategory(ids[2]!, "up")).ok).toBe(true);
    expect(await order()).toEqual([ids[0], ids[2], ids[1]]);
    expect((await services.moveServiceCategory(ids[0]!, "down")).ok).toBe(true);
    expect(await order()).toEqual([ids[2], ids[0], ids[1]]);

    // Positions are contiguous after a move.
    const all = await db.select({ sortOrder: schema.serviceCategory.sortOrder }).from(schema.serviceCategory);
    expect(all.map((r) => r.sortOrder).sort((a, b) => a - b)).toEqual(all.map((_, i) => i));
  });

  it("stores the default price in paise and toggles plan availability", async () => {
    signIn();
    const [cat] = await db.select().from(schema.serviceCategory).where(eq(schema.serviceCategory.name, T("Alpha")));
    const r = await services.saveService(null, { categoryId: cat!.id, name: T("Brake Pads Front"), description: "", sacCode: "9987", price: "1,499.50", minutes: "90", taxRate: "1800", status: "active" });
    expect(r.ok).toBe(true);
    const [svc] = await db.select().from(schema.serviceMaster).where(eq(schema.serviceMaster.name, T("Brake Pads Front")));
    expect(svc).toMatchObject({ defaultPrice: 149950, defaultMinutes: 90, taxRate: 1800, sacCode: "9987" });
    expect((await services.saveService(null, { categoryId: cat!.id, name: T("brake pads front").replace("ZZ brake", "zz Brake"), description: "", sacCode: "", price: "10", minutes: "30", taxRate: "1800", status: "active" })).ok).toBe(false);

    const [p] = await db.insert(schema.plan).values({ code: `pm-${stamp}`, name: T("Plan") }).returning();
    created.plans.push(p!.id);
    // Plans → Plan Services: Super Admin with the Plans area only.
    expect((await services.setPlanService(svc!.id, p!.id, true)).ok).toBe(false);
    signIn([...ALL_MASTERS, "plans"], "super_admin");
    // A second active service, in its own category so the other tests' counts stay put.
    const beta = await services.saveServiceCategory(null, { name: T("Beta") });
    expect(beta.ok).toBe(true);
    expect((await services.saveService(null, { categoryId: beta.ok ? beta.data.id : "", name: T("Wheel Balancing"), description: "", sacCode: "9987", price: "399", minutes: "30", taxRate: "1800", status: "active" })).ok).toBe(true);
    const listed = async () => (await db.select({ id: schema.planService.serviceId }).from(schema.planService).where(eq(schema.planService.planId, p!.id))).map((r) => r.id);
    const activeCount = (await db.select({ id: schema.serviceMaster.id }).from(schema.serviceMaster).where(eq(schema.serviceMaster.status, "active"))).length;

    // A new plan has no list: it offers every active service, so ticking one changes nothing.
    expect((await services.setPlanService(svc!.id, p!.id, true)).ok).toBe(true);
    expect(await listed()).toHaveLength(0);
    // Unticking one gives the plan its own list: every active service except that one.
    expect(await services.setPlanService(svc!.id, p!.id, false)).toMatchObject({ ok: true });
    expect((await listed()).length).toBe(activeCount - 1);
    expect(await listed()).not.toContain(svc!.id);
    expect((await services.setPlanService(svc!.id, p!.id, true)).ok).toBe(true);
    expect(await listed()).toContain(svc!.id);
    expect((await services.setPlanService(svc!.id, p!.id, true)).ok).toBe(true); // idempotent
    expect((await listed()).length).toBe(activeCount);
    // Back to following Service Master.
    expect(await services.offerAllServicesOnPlan(p!.id)).toMatchObject({ ok: true });
    expect(await listed()).toHaveLength(0);
    // The last service on a list can't go: an empty list would mean every service again.
    await db.insert(schema.planService).values({ planId: p!.id, serviceId: svc!.id });
    expect(await services.setPlanService(svc!.id, p!.id, false)).toMatchObject({ ok: false, message: expect.stringMatching(/only service/) });
    expect(await listed()).toEqual([svc!.id]);
    signIn();
  });

  it("ticks or clears a column of the plan matrix at once", async () => {
    const [p] = await db.insert(schema.plan).values({ code: `pmb-${stamp}`, name: T("Bulk Plan") }).returning();
    created.plans.push(p!.id);
    const [brake] = await db.select().from(schema.serviceMaster).where(eq(schema.serviceMaster.name, T("Brake Pads Front")));
    const [wheel] = await db.select().from(schema.serviceMaster).where(eq(schema.serviceMaster.name, T("Wheel Balancing")));
    const both = [brake!.id, wheel!.id];
    const listed = async () => (await db.select({ id: schema.planService.serviceId }).from(schema.planService).where(eq(schema.planService.planId, p!.id))).map((r) => r.id);

    // Super Admin with the Plans area only.
    signIn([...ALL_MASTERS, "plans"]);
    expect((await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: false })).ok).toBe(false);
    signIn([...ALL_MASTERS, "plans"], "super_admin");
    // A third active service, so clearing the first two leaves the plan something.
    expect((await services.saveService(null, { categoryId: wheel!.categoryId, name: T("Tyre Rotation"), description: "", sacCode: "9987", price: "599", minutes: "45", taxRate: "1800", status: "active" })).ok).toBe(true);

    // No list yet: ticking changes nothing, clearing gives the plan every other active service.
    const activeCount = (await db.select({ id: schema.serviceMaster.id }).from(schema.serviceMaster).where(eq(schema.serviceMaster.status, "active"))).length;
    expect(await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: true })).toMatchObject({ ok: true, data: { changed: 0 } });
    expect(await listed()).toHaveLength(0);
    expect(await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: false })).toMatchObject({ ok: true, data: { changed: 2 } });
    expect((await listed()).length).toBe(activeCount - 2);
    expect(await listed()).not.toContain(brake!.id);

    // Ticking adds them back; repeating it is a no-op.
    expect(await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: true })).toMatchObject({ ok: true, data: { changed: 2 } });
    expect((await listed()).length).toBe(activeCount);
    expect(await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: true })).toMatchObject({ ok: true, data: { changed: 0 } });

    // Clearing every service on the list is refused: an empty list would mean every service again.
    await db.delete(schema.planService).where(eq(schema.planService.planId, p!.id));
    await db.insert(schema.planService).values(both.map((serviceId) => ({ planId: p!.id, serviceId })));
    expect(await services.setPlanServices({ planId: p!.id, serviceIds: both, enabled: false })).toMatchObject({ ok: false, message: expect.stringMatching(/no services/) });
    expect((await listed()).sort()).toEqual([...both].sort());
    signIn();
  });

  it("bulk reset writes only the selected garages and logs one entry per garage", async () => {
    signIn();
    const [svc] = await db.select().from(schema.serviceMaster).where(eq(schema.serviceMaster.name, T("Brake Pads Front")));
    const [a, b, c] = [await newGarage("Reset A"), await newGarage("Reset B"), await newGarage("Reset C")];
    const row = (garageId: string, price: number, minutes: number) => ({ garageId, serviceMasterId: svc!.id, name: "Brake pads — front", price, minutes });
    await db.insert(schema.garageService).values([row(a, 1800_00, 120), row(b, 1299_00, 90), row(c, 2100_00, 60)]);

    const r = await services.resetGarageOverrides({ serviceId: svc!.id, garageIds: [a, b], fields: ["price"] });
    expect(r).toMatchObject({ ok: true, data: { garages: 2 } });

    const rows = await db.select().from(schema.garageService).where(eq(schema.garageService.serviceMasterId, svc!.id));
    const by = Object.fromEntries(rows.map((x) => [x.garageId, x]));
    expect(by[a]).toMatchObject({ price: 149950, minutes: 120 }); // time untouched: only price was chosen
    expect(by[b]).toMatchObject({ price: 149950, minutes: 90 });
    expect(by[c]).toMatchObject({ price: 2100_00, minutes: 60 }); // not selected

    const logs = await db
      .select()
      .from(schema.activityLog)
      .where(and(eq(schema.activityLog.actorId, userId), eq(schema.activityLog.entityType, "garage_service")));
    expect(logs.map((l) => l.garageId).sort()).toEqual([a, b].sort());

    // Minutes only, and a garage already matching is a no-op.
    const again = await services.resetGarageOverrides({ serviceId: svc!.id, garageIds: [a, b], fields: ["minutes"] });
    expect(again).toMatchObject({ ok: true, data: { garages: 1 } });
    const [ra] = await db.select().from(schema.garageService).where(and(eq(schema.garageService.garageId, a), eq(schema.garageService.serviceMasterId, svc!.id)));
    expect(ra!.minutes).toBe(90);

    // The read-only overrides view: C still differs, A and B match the master now.
    const q = await import("@bms-carvolf/core/features/platform/masters/service-queries");
    const list = { page: 1, size: 25 } as const;
    const detail = await q.getService(svc!.id);
    expect(detail).toMatchObject({ garages: 3, overrides: 1 });
    const all = await q.listGarageOverrides(detail!, list, { changedOnly: false });
    expect(all.total).toBe(3);
    const changed = await q.listGarageOverrides(detail!, { ...list, q: "Reset C" }, { changedOnly: true });
    expect(changed.rows.map((x) => x.garageId)).toEqual([c]);
    expect(changed.rows[0]).toMatchObject({ price: 2100_00, minutes: 60, changed: true, branchRows: 0, planName: null });
    const inCategory = await q.listServices({ ...list, sort: { field: "overrides", dir: "desc" } }, { categoryId: detail!.categoryId });
    expect(inCategory.rows.find((x) => x.id === svc!.id)).toMatchObject({ garages: 3, overrides: 1 });

    // In use: garages offer it, so it can't be deleted.
    const del = await services.deleteService(svc!.id);
    expect(del.ok).toBe(false);
    expect((await services.resetGarageOverrides({ serviceId: svc!.id, garageIds: [], fields: ["price"] })).ok).toBe(false);
  });

  it("orders services by drag, switches a category on and off, and scopes the catalogue to a garage", async () => {
    signIn();
    const [cat] = await db.select().from(schema.serviceCategory).where(eq(schema.serviceCategory.name, T("Alpha")));
    const base = { categoryId: cat!.id, description: "", sacCode: "9987", price: "500", minutes: "30", taxRate: "1800", status: "active" as const };
    expect((await services.saveService(null, { ...base, name: T("Wheel Alignment") })).ok).toBe(true);
    expect((await services.saveService(null, { ...base, name: T("AC Gas Top-Up") })).ok).toBe(true);
    const order = async () =>
      (await db.select({ name: schema.serviceMaster.name, sortOrder: schema.serviceMaster.sortOrder }).from(schema.serviceMaster).where(eq(schema.serviceMaster.categoryId, cat!.id)))
        .sort((x, y) => x.sortOrder - y.sortOrder)
        .map((x) => x.name);
    // New services go to the end, in the order they were added.
    expect(await order()).toEqual([T("Brake Pads Front"), T("Wheel Alignment"), T("AC Gas Top-Up")]);

    const [ac] = await db.select().from(schema.serviceMaster).where(eq(schema.serviceMaster.name, T("AC Gas Top-Up")));
    expect((await services.moveService(ac!.id, 0)).ok).toBe(true);
    expect(await order()).toEqual([T("AC Gas Top-Up"), T("Brake Pads Front"), T("Wheel Alignment")]);
    expect((await services.moveService(ac!.id, 99)).ok).toBe(true); // past the end: last
    expect(await order()).toEqual([T("Brake Pads Front"), T("Wheel Alignment"), T("AC Gas Top-Up")]);

    const q = await import("@bms-carvolf/core/features/platform/masters/service-queries");
    const alpha = async () => (await q.listServiceCategories()).find((c) => c.id === cat!.id)!;

    // Garage scope: the garage's own price and time beside the master; pending garages aren't onboarded.
    const [c] = await db.select({ id: schema.garage.id }).from(schema.garage).where(eq(schema.garage.name, T("Reset C")));
    await db.update(schema.garage).set({ status: "active" }).where(eq(schema.garage.id, c!.id));
    const rows = await q.listCatalogue({ categoryId: cat!.id }, { garageId: c!.id });
    expect(rows.map((r) => r.name)).toEqual([T("Brake Pads Front"), T("Wheel Alignment"), T("AC Gas Top-Up")]);
    expect(rows[0]).toMatchObject({ defaultPrice: 149950, garagePrice: 2100_00, garageMinutes: 60 });
    expect(rows[1]).toMatchObject({ garagePrice: null }); // not offered there
    expect(await q.serviceScopeSummary({ garageId: c!.id })).toMatchObject({ garageCount: 1, customised: 1, garage: { value: c!.id, code: expect.any(String) } });
    const searched = await q.listCatalogue({ q: `wheel alignment ${stamp}` }, {});
    expect(searched.map((r) => r.name)).toEqual([T("Wheel Alignment")]);

    // The category switch syncs garages too, so the customised copy goes back to the master price.
    expect(await services.setCategoryActive(cat!.id, false)).toMatchObject({ ok: true });
    expect(await alpha()).toMatchObject({ services: 3, active: 0 });
    expect(await services.setCategoryActive(cat!.id, true)).toMatchObject({ ok: true });
    expect(await alpha()).toMatchObject({ services: 3, active: 3 });
    expect((await q.listCatalogue({ categoryId: cat!.id }, { garageId: c!.id }))[0]).toMatchObject({ garagePrice: 149950 });
  });

  it("validates states and cities, keeps them unique and protects ones in use", async () => {
    signIn();
    h.tags = [];
    const s = await locations.saveState(null, { name: T("Pradesh"), code: "qz", gstCode: "98", isUnionTerritory: false });
    expect(s.ok).toBe(true);
    expect(h.tags).toContain("master:locations");
    const stateId = s.ok ? s.data.id : "";
    const [row] = await db.select().from(schema.state).where(eq(schema.state.id, stateId));
    expect(row!.code).toBe("QZ");

    const bad = await locations.saveState(null, { name: T("Bad"), code: "Q1", gstCode: "8", isUnionTerritory: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual(["code", "gstCode"]);
    const clash = await locations.saveState(null, { name: T("pradesh").replace("ZZ pradesh", "zz PRADESH"), code: "QZ", gstCode: "98", isUnionTerritory: true });
    expect(clash.ok).toBe(false);
    if (!clash.ok) expect(Object.keys(clash.fieldErrors ?? {}).sort()).toEqual(["code", "gstCode", "name"]);

    const city = await locations.saveCity(null, { stateId, name: "Testpur" });
    expect(city.ok).toBe(true);
    expect((await locations.saveCity(null, { stateId, name: "TESTPUR" })).ok).toBe(false);
    const cityId = city.ok ? city.data.id : "";

    // A customer in one of its cities keeps the city and the state.
    const garageId = await newGarage("Location Garage");
    await db.insert(schema.customer).values({ garageId, code: "CU-0002", name: "Neha Joshi", phone: "+919829000002", cityId });
    const usedCity = await locations.deleteCity(cityId);
    expect(usedCity.ok).toBe(false);
    if (!usedCity.ok) expect(usedCity.message).toMatch(/customers use it/);
    expect(await locations.deleteState(stateId)).toMatchObject({ ok: false, message: expect.stringMatching(/use it or its cities/) });

    // Once nothing uses them, the state goes with its cities.
    await db.delete(schema.customer).where(eq(schema.customer.garageId, garageId));
    expect((await locations.saveCity(null, { stateId, name: "Second Testpur" })).ok).toBe(true);
    expect(await locations.deleteState(stateId)).toMatchObject({ ok: true, message: `Deleted ${T("Pradesh")} with 2 cities.` });
    expect(await db.select().from(schema.city).where(eq(schema.city.stateId, stateId))).toHaveLength(0);
  });

  it("keeps every garage's copy in line with Service Master and its plans", async () => {
    signIn([...ALL_MASTERS, "plans"], "super_admin");
    const garageA = await newGarage("Sync A");
    const garageB = await newGarage("Sync B");
    const [p] = await db.insert(schema.plan).values({ code: `sync-${stamp}`, name: T("Sync Plan") }).returning();
    created.plans.push(p!.id);
    const now = new Date();
    await db.insert(schema.garageSubscription).values([garageA, garageB].map((garageId) => ({ garageId, planId: p!.id, status: "active" as const, currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 864e5) })));
    const gamma = await services.saveServiceCategory(null, { name: T("Gamma") });
    const base = { categoryId: gamma.ok ? gamma.data.id : "", description: "", sacCode: "9987", price: "500", minutes: "60", taxRate: "1800", status: "active" as const };

    // New active service: both garages on the plan (no service list = everything) get it.
    const made = await services.saveService(null, { ...base, name: T("Nitrogen Fill") });
    const sid = made.ok ? made.data.id : "";
    const copies = async () => Object.fromEntries((await db.select().from(schema.garageService).where(eq(schema.garageService.serviceMasterId, sid))).map((c) => [c.garageId, c]));
    expect(Object.keys(await copies()).sort()).toEqual([garageA, garageB].sort());

    // A copy left out of step (older data) follows the next master edit like the rest.
    await db.update(schema.garageService).set({ price: 450_00, name: "Old name" }).where(and(eq(schema.garageService.serviceMasterId, sid), eq(schema.garageService.garageId, garageB)));
    expect((await services.saveService(sid, { ...base, name: T("Nitrogen Tyre Fill"), price: "600", minutes: "45" })).ok).toBe(true);
    let by = await copies();
    for (const g of [garageA, garageB]) expect(by[g]).toMatchObject({ name: T("Nitrogen Tyre Fill"), price: 600_00, minutes: 45, isActive: true });

    // Inactive in the master: hidden in every garage; active again: back, with no duplicates.
    expect((await services.saveService(sid, { ...base, name: T("Nitrogen Tyre Fill"), price: "600", minutes: "45", status: "inactive" })).ok).toBe(true);
    by = await copies();
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([false, false]);
    expect((await services.saveService(sid, { ...base, name: T("Nitrogen Tyre Fill"), price: "600", minutes: "45" })).ok).toBe(true);
    by = await copies();
    expect(Object.keys(by)).toHaveLength(2);
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([true, true]);

    // Taken off the plan: hidden for its garages; offered again: back.
    expect((await services.setPlanService(sid, p!.id, false)).ok).toBe(true);
    by = await copies();
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([false, false]);
    expect((await services.offerAllServicesOnPlan(p!.id)).ok).toBe(true);
    expect((await copies())[garageA]!.isActive).toBe(true);

    // A category rename and the category switch reach every garage on save.
    const gammaId = gamma.ok ? gamma.data.id : "";
    expect((await services.saveServiceCategory(gammaId, { name: T("Gamma Care") })).ok).toBe(true);
    by = await copies();
    expect([by[garageA]!.category, by[garageB]!.category]).toEqual([T("Gamma Care"), T("Gamma Care")]);
    expect((await services.setCategoryActive(gammaId, false)).ok).toBe(true);
    by = await copies();
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([false, false]);
    expect((await services.setCategoryActive(gammaId, true)).ok).toBe(true);
    by = await copies();
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([true, true]);

    // A garage moved to a plan that doesn't offer the service loses it; the other garage keeps it.
    const other = await services.saveService(null, { ...base, name: T("Wheel Wash") });
    const [narrow] = await db.insert(schema.plan).values({ code: `sync2-${stamp}`, name: T("Sync Narrow") }).returning();
    created.plans.push(narrow!.id);
    await db.insert(schema.planService).values({ planId: narrow!.id, serviceId: other.ok ? other.data.id : "" });
    const subs = await import("@bms-carvolf/core/features/platform/subscriptions");
    await db.transaction((tx) => subs.changePlan(tx, { kind: "platform", ctx: h.ctx as never }, garageA, narrow!.id, "monthly"));
    by = await copies();
    expect([by[garageA]!.isActive, by[garageB]!.isActive]).toEqual([false, true]);
  });

  it("Facility Master: Super Admin only; renames and deletes carry into branches", async () => {
    const fac = await import("@bms-carvolf/core/features/platform/masters/facility-actions");
    const garageId = await newGarage("Facility Garage");
    const name = T("Valet Desk");

    signIn();
    expect((await fac.saveFacility(null, { name })).ok).toBe(false); // an Admin can't

    signIn(ALL_MASTERS, "super_admin");
    const made = await fac.saveFacility(null, { name });
    if (!made.ok) throw new Error(made.message);
    expect((await fac.saveFacility(null, { name: name.toUpperCase() })).ok).toBe(false); // duplicate, any case

    const [br] = await db.insert(schema.branch).values({ garageId, code: "FAC", name: "Main", details: { facilities: ["Car Wash", name] } }).returning();
    const facilitiesOf = async () => ((await db.select({ d: schema.branch.details }).from(schema.branch).where(eq(schema.branch.id, br!.id)))[0]!.d as { facilities: string[] }).facilities;

    const renamed = T("Valet Parking");
    expect((await fac.saveFacility(made.data.id, { name: renamed })).ok).toBe(true);
    expect(await facilitiesOf()).toEqual(["Car Wash", renamed]);

    expect((await fac.deleteFacility(made.data.id)).ok).toBe(true);
    expect(await facilitiesOf()).toEqual(["Car Wash"]);
  });

  it("lets a Super Admin delete in-use masters; garage records keep their copy, invoices keep their state", async () => {
    signIn();
    const garageId = await newGarage("Override Garage");
    const [make] = await db.insert(schema.vehicleMake).values({ name: T("Override Motors"), segment: "mass_market" }).returning();
    const [model] = await db.insert(schema.vehicleModel).values({ makeId: make!.id, name: "Dzire" }).returning();
    const [variant] = await db.insert(schema.vehicleVariant).values({ modelId: model!.id, name: "ZXi", fuel: "petrol", transmission: "manual" }).returning();
    const [cust] = await db.insert(schema.customer).values({ garageId, code: "CU-0009", name: "Arjun Mehta", phone: "+919829000009" }).returning();
    const [veh] = await db
      .insert(schema.vehicle)
      .values({ garageId, customerId: cust!.id, variantId: variant!.id, make: "Override Motors", model: "Dzire", registrationNo: "RJ-14-OV-1001", registrationKey: `RJ14OV${stamp}`, qrToken: `qr-ov-${stamp}` })
      .returning();

    // An Admin can't override; the in-use reason stands.
    expect(await vehicles.deleteMake(make!.id, true)).toMatchObject({ ok: false, message: expect.stringMatching(/Super Admin/) });
    expect(await vehicles.deleteMake(make!.id)).toMatchObject({ ok: false, message: expect.stringMatching(/1 vehicle across garages/) });

    // A Super Admin can: the vehicle keeps its make and model text and loses the variant link.
    signIn(ALL_MASTERS, "super_admin");
    expect(await vehicles.deleteMake(make!.id, true)).toMatchObject({ ok: true, message: expect.stringMatching(/with 1 model and 1 variant\. Garage records keep their own copy/) });
    const [after] = await db.select().from(schema.vehicle).where(eq(schema.vehicle.id, veh!.id));
    expect(after).toMatchObject({ variantId: null, make: "Override Motors", model: "Dzire" });
    const [audit] = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.entityId, make!.id), eq(schema.activityLog.action, "delete")));
    expect(audit!.summary).toMatch(/Super Admin override: 1 vehicle across garages use its models/);

    // A state on an issued invoice stays, even for a Super Admin.
    const st = await locations.saveState(null, { name: T("Taxland"), code: "TX", gstCode: "97", isUnionTerritory: false });
    const stateId = st.ok ? st.data.id : "";
    const [br] = await db.insert(schema.branch).values({ garageId, code: "MAIN", name: "Main", stateId }).returning();
    const [inv] = await db.insert(schema.invoice).values({ garageId, branchId: br!.id, customerId: cust!.id, customerName: "Arjun Mehta", placeOfSupplyStateId: stateId }).returning();
    expect(await locations.deleteState(stateId, true)).toMatchObject({ ok: false, message: expect.stringMatching(/tax records/) });
    await db.delete(schema.invoice).where(eq(schema.invoice.id, inv!.id));
    // Without invoices, the override goes through and the branch keeps its address without the state.
    expect(await locations.deleteState(stateId)).toMatchObject({ ok: false, message: expect.stringMatching(/branches or customers use it/) });
    expect((await locations.deleteState(stateId, true)).ok).toBe(true);
    const [b] = await db.select().from(schema.branch).where(eq(schema.branch.id, br!.id));
    expect(b!.stateId).toBeNull();
    signIn();
  });

  it("keeps part categories and brands unique and protects ones garages use", async () => {
    signIn();
    const cat = await parts.savePartCategory(null, { name: T("Brake System"), hsnCode: "8708", defaultTaxRate: "2800" });
    expect(cat.ok).toBe(true);
    expect((await parts.savePartCategory(null, { name: T("brake system").replace("ZZ brake", "zz BRAKE"), hsnCode: "", defaultTaxRate: "" })).ok).toBe(false);
    expect((await parts.savePartCategory(null, { name: T("Bad HSN"), hsnCode: "87", defaultTaxRate: "" })).ok).toBe(false);

    const brand = await parts.savePartBrand(null, { name: T("Bosch"), isOem: false });
    expect(brand.ok).toBe(true);
    const brandId = brand.ok ? brand.data.id : "";
    const garageId = await newGarage("Parts Garage");
    await db.insert(schema.part).values({ garageId, partNumber: `BP-${stamp}`, name: "Brake pads — front", brandId, sellingPrice: 1450_00 });
    const blocked = await parts.deletePartBrand(brandId);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.message).toMatch(/1 part/);
    expect((await parts.deletePartCategory(cat.ok ? cat.data.id : "")).ok).toBe(true);
  });
  it("lists every master with counts, filters and sorting", async () => {
    signIn();
    const list = { page: 1, size: 10 } as const;
    const vq = await import("@bms-carvolf/core/features/platform/masters/vehicle-queries");
    const makes = await vq.listMakes({ ...list, q: `motors ${stamp}`, sort: { field: "vehicles", dir: "desc" } });
    expect(makes.rows[0]).toMatchObject({ name: T("Motors"), models: 1, variants: 1, vehicles: 1 });
    const models = await vq.listModels({ ...list, sort: { field: "variants", dir: "desc" } }, { makeId: makes.rows[0]!.id });
    expect(models.rows).toHaveLength(1);
    expect(models.rows[0]).toMatchObject({ name: "Swift", variants: 1, vehicles: 1, parts: 0 });
    const variants = await vq.listVariants({ ...list, sort: { field: "vehicles", dir: "desc" } }, { makeId: makes.rows[0]!.id, fuel: "petrol", status: "inactive" });
    expect(variants.rows[0]).toMatchObject({ name: "VXi", vehicles: 1 });
    expect((await vq.vehicleMasterStats()).makes).toBeGreaterThan(0);
    expect((await vq.vehicleMasterPickers()).models.some((m) => m.makeId === makes.rows[0]!.id)).toBe(true);

    const lq = await import("@bms-carvolf/core/features/platform/masters/location-queries");
    expect((await lq.listStates({ ...list, sort: { field: "cities", dir: "desc" } }, { kind: "state" })).total).toBeGreaterThanOrEqual(0);
    expect((await lq.listCities({ ...list, q: "a", sort: { field: "used", dir: "desc" } })).rows.length).toBeLessThanOrEqual(10);
    expect(await lq.locationStats()).toHaveProperty("cities");

    const pq = await import("@bms-carvolf/core/features/platform/masters/parts-queries");
    expect((await pq.listPartBrands({ ...list, q: `bosch ${stamp}`, sort: { field: "parts", dir: "desc" } }, { oem: "aftermarket" })).rows[0]).toMatchObject({ name: T("Bosch"), parts: 1 });
    expect((await pq.listPartCategories({ ...list, sort: { field: "rate", dir: "asc" } })).rows.length).toBeLessThanOrEqual(10);
    expect(await pq.partsMasterStats()).toHaveProperty("oem");

    const sq = await import("@bms-carvolf/core/features/platform/masters/service-queries");
    expect((await sq.listServiceCategories()).some((c) => c.name === T("Alpha") && c.services === 3 && c.active === 3)).toBe(true);
    expect(Array.isArray(await sq.listPlanColumns())).toBe(true);
  });
});
