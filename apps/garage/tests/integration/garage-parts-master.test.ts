import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, inArray, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";

/*
 * Settings → Parts Master: a garage's own part categories and brands, and how the part drawer
 * files parts under them. The signed-in garage and its rights are set per test.
 */

const url = process.env.TEST_DATABASE_URL;

type Ctx = { user: { id: string; name: string; email: string }; garage: { id: string; name: string; code: string; status: string }; staff: { id: string; name: string; roleKey: string; roleName: string }; branch: { id: string; name: string; code: string }; rights: string[] };
const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@/server/auth/session", () => {
  class ForbiddenError extends Error {
    constructor(message = "You don't have permission to do that.") {
      super(message);
      this.name = "ForbiddenError";
    }
  }
  return {
    ForbiddenError,
    assertCan: async (module: string, right: string) => {
      const ctx = auth.ctx as Ctx | null;
      if (!ctx?.rights.includes(`${module}.${right}`)) throw new ForbiddenError();
      return ctx;
    },
  };
});
vi.mock("next/cache", () => ({ updateTag: () => {}, revalidateTag: () => {}, revalidatePath: () => {}, cacheTag: () => {}, cacheLife: () => {} }));

const ALL = ["settings.settings", "inventory.create", "inventory.edit", "inventory.delete"];

describe.skipIf(!url)("garage parts master (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString(36);
  const T = (s: string) => `ZZ ${s} ${stamp}`;
  const users: string[] = [];
  const garages: string[] = [];
  let a: Ctx;
  let b: Ctx;

  let master: typeof import("@/features/settings/parts-master-actions");
  let parts: typeof import("@/features/inventory/parts/actions");
  let partToInput: typeof import("@/features/inventory/parts/schemas").partToInput;

  async function makeGarage(code: string): Promise<Ctx> {
    const userId = `gpm-${code.toLowerCase()}-${stamp}`;
    users.push(userId);
    await db.insert(schema.user).values({ id: userId, name: "Store Keeper", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `${code}${stamp.toUpperCase()}`, name: T(code) }).returning();
    garages.push(g!.id);
    const [br] = await db.insert(schema.branch).values({ garageId: g!.id, code: "T1", name: "Main Branch" }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId: g!.id, userId, employeeCode: "EMP-0001", name: "Store Keeper" }).returning();
    return {
      user: { id: userId, name: "Store Keeper", email: `${userId}@example.test` },
      garage: { id: g!.id, name: g!.name, code: g!.code, status: "active" },
      staff: { id: s!.id, name: "Store Keeper", roleKey: "garage_admin", roleName: "Garage Admin" },
      branch: { id: br!.id, name: "Main Branch", code: "T1" },
      rights: ALL,
    };
  }

  const as = (ctx: Ctx, rights = ALL) => (auth.ctx = { ...ctx, rights });
  const newPart = (over: Record<string, unknown> = {}) => ({
    name: "Clutch plate",
    partNumber: `CL-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    type: "part",
    categoryId: "",
    brandId: "",
    brandCustom: "",
    isUniversal: true,
    modelIds: [],
    unit: "nos",
    hsnCode: "",
    taxRate: "1800",
    purchasePrice: "",
    sellingPrice: "2400",
    mrp: "",
    reorderLevel: "",
    maxLevel: "",
    openingStock: "",
    rack: "",
    shelf: "",
    description: "",
    ...over,
  });
  const partRow = async (id: string) => (await db.select().from(schema.part).where(eq(schema.part.id, id)))[0]!;

  beforeAll(async () => {
    master = await import("@/features/settings/parts-master-actions");
    parts = await import("@/features/inventory/parts/actions");
    partToInput = (await import("@/features/inventory/parts/schemas")).partToInput;
    a = await makeGarage("GPA");
    b = await makeGarage("GPB");
    await db.insert(schema.partCategoryMaster).values({ name: T("Shared Brakes"), hsnCode: "8708", defaultTaxRate: 2800 });
  });

  afterAll(async () => {
    if (garages.length) {
      await db.delete(schema.stockMovement).where(inArray(schema.stockMovement.garageId, garages));
      await db.delete(schema.garage).where(inArray(schema.garage.id, garages));
    }
    await db.delete(schema.partCategoryMaster).where(like(schema.partCategoryMaster.name, `ZZ % ${stamp}`));
    if (users.length) await db.delete(schema.user).where(inArray(schema.user.id, users));
    await pool.end();
  });

  let clutch = "";
  let brand = "";
  let partId = "";

  it("adds a category and a brand; names are unique per garage and can't repeat a shared one", async () => {
    as(a);
    const c = await master.saveGaragePartCategory(null, { name: T("Clutch Kits"), hsnCode: "8708", defaultTaxRate: "1800" });
    expect(c.ok).toBe(true);
    clutch = c.ok ? c.data.id : "";
    const br = await master.saveGaragePartBrand(null, { name: T("Sai Auto") });
    expect(br.ok).toBe(true);
    brand = br.ok ? br.data.id : "";

    const dup = await master.saveGaragePartCategory(null, { name: T("clutch kits").replace("ZZ", "zz"), hsnCode: "", defaultTaxRate: "" });
    expect(dup).toMatchObject({ ok: false, fieldErrors: { name: [expect.stringContaining("already exists")] } });
    const shared = await master.saveGaragePartCategory(null, { name: T("Shared Brakes"), hsnCode: "", defaultTaxRate: "" });
    expect(shared).toMatchObject({ ok: false, fieldErrors: { name: [expect.stringContaining("CarVolf list")] } });

    // Another garage may use the same name.
    as(b);
    expect((await master.saveGaragePartCategory(null, { name: T("Clutch Kits"), hsnCode: "", defaultTaxRate: "" })).ok).toBe(true);
  });

  it("files a part under the garage category and brand, and maps back for editing", async () => {
    as(a);
    const r = await parts.createPart(newPart({ categoryId: clutch, brandId: brand }) as never);
    expect(r.ok).toBe(true);
    partId = r.ok ? r.data.id : "";
    const row = await partRow(partId);
    expect(row).toMatchObject({ categoryId: null, garageCategoryId: clutch, category: T("Clutch Kits"), brandId: null, garageBrandId: brand, brand: T("Sai Auto") });
    const input = partToInput(row, [], null);
    expect(input).toMatchObject({ categoryId: clutch, brandId: brand, brandCustom: "" });
  });

  it("renaming rewrites the name on the garage's parts", async () => {
    as(a);
    expect((await master.saveGaragePartCategory(clutch, { name: T("Clutch Sets"), hsnCode: "8708", defaultTaxRate: "1800" })).ok).toBe(true);
    expect((await master.saveGaragePartBrand(brand, { name: T("Sai Auto Parts") })).ok).toBe(true);
    expect(await partRow(partId)).toMatchObject({ category: T("Clutch Sets"), brand: T("Sai Auto Parts") });
  });

  it("refuses to delete while a live part uses it", async () => {
    as(a);
    expect(await master.deleteGaragePartCategory(clutch)).toMatchObject({ ok: false, message: expect.stringContaining("1 part uses it") });
    expect(await master.deleteGaragePartBrand(brand)).toMatchObject({ ok: false });
  });

  it("keeps garages apart: another garage can't edit, delete or file parts under these", async () => {
    as(b);
    expect((await master.saveGaragePartCategory(clutch, { name: T("Hijacked"), hsnCode: "", defaultTaxRate: "" })).ok).toBe(false);
    expect((await master.deleteGaragePartBrand(brand)).ok).toBe(false);
    const r = await parts.createPart(newPart({ categoryId: clutch, brandId: brand }) as never);
    expect(r.ok).toBe(true);
    const row = await partRow(r.ok ? r.data.id : "");
    expect(row).toMatchObject({ garageCategoryId: null, category: null, garageBrandId: null, brand: null });
    expect((await db.select().from(schema.garagePartCategory).where(eq(schema.garagePartCategory.id, clutch)))[0]!.name).toBe(T("Clutch Sets"));
  });

  it("needs the settings right", async () => {
    as(a, ["inventory.create"]);
    expect(await master.saveGaragePartBrand(null, { name: T("No Right") })).toMatchObject({ ok: false, message: expect.stringContaining("permission") });
    expect((await master.deleteGaragePartCategory(clutch)).ok).toBe(false);
  });

  it("deletes once no live part uses it", async () => {
    as(a);
    await db.update(schema.part).set({ categoryId: null, garageCategoryId: null, category: null, garageBrandId: null, brand: null }).where(eq(schema.part.id, partId));
    expect(await master.deleteGaragePartCategory(clutch)).toMatchObject({ ok: true });
    expect(await master.deleteGaragePartBrand(brand)).toMatchObject({ ok: true });
    expect(await db.select().from(schema.garagePartCategory).where(eq(schema.garagePartCategory.id, clutch))).toEqual([]);
  });
});
