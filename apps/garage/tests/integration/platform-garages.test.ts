import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/db";
import type { PlatformContext } from "@/server/auth/session";
import { can, enabledModules, landingPath, sanitizePermissions } from "@/lib/access";
import { gstinChecksumValid } from "@/lib/validation";
import { PLAN_MODULE_DEFAULTS } from "@/config/modules";
import { ROLE_TEMPLATES } from "@/config/role-templates";
import { hashInviteToken, inviteIdentifier } from "@/features/staff/invite-token";
import { provisionSchema, type ProvisionInput } from "@/features/platform/garages/schemas";
import type { LoginDirectory } from "@/features/platform/provision";

/*
 * The route handler test runs the real DAL (assertPlatform → getContext). Only the edges are
 * faked: Better Auth's session lookup, Next's request headers/cookies and cacheLife.
 */
const session = vi.hoisted(() => ({ user: null as null | { id: string; name: string; email: string } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("@/server/auth/auth", () => ({
  auth: { api: { getSession: async () => (session.user ? { user: session.user, session: { id: "s" } } : null) } },
}));

const url = process.env.TEST_DATABASE_URL;

function validGstin(stateCode: string): string {
  const base = `${stateCode}ABCDE1234F1Z`;
  for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (gstinChecksumValid(base + c)) return base + c;
  throw new Error("no checksum");
}

describe.skipIf(!url)("platform garages (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" }) as unknown as Db;
  const stamp = Date.now().toString().slice(-8);
  const adminId = `pg-admin-${stamp}`;
  const outsiderId = `pg-outsider-${stamp}`;
  const emailDomain = `pg${stamp}.example.test`;
  let ctx: PlatformContext;
  let stateId = "";
  let gstCode = "";
  let planId = "";
  let services: string[] = [];
  let categoryId = "";
  const garageIds: string[] = [];
  let provision: typeof import("@/features/platform/provision");
  let service: typeof import("@/features/platform/garages/service");

  /** Better Auth's adapter, faked on the test database (users without passwords). */
  const directory: LoginDirectory = {
    async findByEmail(email) {
      const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
      if (!u) return null;
      const [a] = await db.select({ id: schema.account.id }).from(schema.account).where(and(eq(schema.account.userId, u.id), eq(schema.account.providerId, "credential")));
      return { id: u.id, hasPassword: Boolean(a) };
    },
    async create({ email, name }) {
      const id = `pg-${randomUUID()}`;
      await db.insert(schema.user).values({ id, email, name });
      return { id };
    },
    async remove(userId) {
      await db.delete(schema.user).where(eq(schema.user.id, userId));
    },
  };

  const input = (over: { code?: string; owner?: string; requiresApproval?: boolean; members?: ProvisionInput["team"]["members"] } = {}): ProvisionInput => ({
    basic: {
      name: "Shree Ganesh Motors",
      code: over.code ?? "",
      type: "multi_brand",
      gstin: validGstin(gstCode),
      email: "",
      phone: "0141 2345678",
      addressLine1: "Plot 14, Tonk Road",
      stateId,
      cityId: "",
      pincode: "302015",
    },
    team: {
      owner: { name: "Mahesh Sharma", email: `${over.owner ?? "owner"}@${emailDomain}`, phone: "98290 12345" },
      members: over.members ?? [],
    },
    plan: { planId, cycle: "monthly", startTrial: true, serviceIds: services },
    preferences: { requiresApproval: over.requiresApproval ?? false },
  });

  const create = async (i: ProvisionInput) => {
    const r = await provision.createGarage(db, ctx, provisionSchema.parse(i), directory);
    if (r.ok) garageIds.push(r.result.garageId);
    return r;
  };

  beforeAll(async () => {
    provision = await import("@/features/platform/provision");
    service = await import("@/features/platform/garages/service");
    await db.insert(schema.user).values([
      { id: adminId, name: "CarVolf Admin", email: `${adminId}@example.test` },
      { id: outsiderId, name: "Garage Person", email: `${outsiderId}@example.test` },
    ]);
    await db.insert(schema.platformAdmin).values({ userId: adminId, role: "super_admin", status: "active" });
    ctx = {
      user: { id: adminId, name: "CarVolf Admin", email: `${adminId}@example.test` },
      platform: { role: "super_admin", areas: ["garages"] },
      memberships: [],
      garage: null,
      staff: null,
      branches: [],
      branch: null,
      access: null,
    };
    const [st] = await db.select({ id: schema.state.id, gstCode: schema.state.gstCode }).from(schema.state).limit(1);
    if (st) {
      stateId = st.id;
      gstCode = st.gstCode;
    } else {
      const [row] = await db.insert(schema.state).values({ name: `Test State ${stamp}`, code: "ZZ", gstCode: "99" }).returning();
      stateId = row!.id;
      gstCode = row!.gstCode;
    }
    const [p] = await db
      .insert(schema.plan)
      .values({ code: `pg-pro-${stamp}`, name: "Test Professional", priceMonthly: 2999_00, priceYearly: 2490_00, maxBranches: 1, maxStaff: 3, maxVehiclesPerMonth: 500, trialDays: 14, isPublic: false })
      .returning();
    planId = p!.id;
    await db.insert(schema.planModule).values(PLAN_MODULE_DEFAULTS.professional!.map((moduleKey) => ({ planId, moduleKey })));
    const [cat] = await db.insert(schema.serviceCategory).values({ name: `Test Category ${stamp}` }).returning();
    categoryId = cat!.id;
    const svc = await db
      .insert(schema.serviceMaster)
      .values([
        { categoryId, name: "Periodic Service", defaultPrice: 2499_00, defaultMinutes: 180 },
        { categoryId, name: "Wheel Alignment", defaultPrice: 600_00, defaultMinutes: 45 },
        { categoryId, name: "Ceramic Coating", defaultPrice: 18000_00, defaultMinutes: 960 },
      ])
      .returning();
    // The plan offers only the first two; provisioning must respect plan_service.
    await db.insert(schema.planService).values(svc.slice(0, 2).map((s) => ({ planId, serviceId: s.id })));
    services = svc.slice(0, 2).map((s) => s.id);
  });

  afterAll(async () => {
    if (garageIds.length) await db.delete(schema.garage).where(inArray(schema.garage.id, garageIds));
    await db.delete(schema.plan).where(eq(schema.plan.id, planId));
    await db.delete(schema.serviceMaster).where(eq(schema.serviceMaster.categoryId, categoryId));
    await db.delete(schema.serviceCategory).where(eq(schema.serviceCategory.id, categoryId));
    await db.delete(schema.user).where(like(schema.user.email, `%@${emailDomain}`));
    await db.delete(schema.activityLog).where(eq(schema.activityLog.actorId, adminId));
    await db.delete(schema.user).where(inArray(schema.user.id, [adminId, outsiderId]));
    await pool.end();
    const real = await import("@/server/db");
    await real.db.$client.end();
  });

  it("provisions a complete garage whose owner resolves to full access", async () => {
    const r = await create(input({ members: [{ name: "Ravi Kumar", email: "", phone: "", roleKey: "technician" }] }));
    if (!r.ok) throw new Error(JSON.stringify(r));
    const { garageId, code, invites } = r.result;
    expect(code).toMatch(/^CVG\d{3,}$/);
    expect(r.result.status).toBe("trial");

    const [g] = await db.select().from(schema.garage).where(eq(schema.garage.id, garageId));
    expect(g!.requiresApproval).toBe(false);
    expect(g!.approvedBy).toBe(adminId);
    const branches = await db.select().from(schema.branch).where(eq(schema.branch.garageId, garageId));
    expect(branches).toHaveLength(1);
    expect(branches[0]!.isPrimary).toBe(true);
    expect(branches[0]!.gstin).toBe(validGstin(gstCode));

    const roles = await db.select().from(schema.role).where(eq(schema.role.garageId, garageId));
    expect(roles.map((x) => x.key).sort()).toEqual(ROLE_TEMPLATES.map((t) => t.key).sort());

    const team = await db
      .select({ id: schema.staff.id, userId: schema.staff.userId, roleKey: schema.role.key, permissions: schema.role.permissions, code: schema.staff.employeeCode })
      .from(schema.staff)
      .innerJoin(schema.role, eq(schema.staff.roleId, schema.role.id))
      .where(eq(schema.staff.garageId, garageId))
      .orderBy(schema.staff.employeeCode);
    expect(team.map((t) => [t.code, t.roleKey])).toEqual([
      ["EMP-0001", "garage_admin"],
      ["EMP-0002", "technician"],
    ]);
    const owner = team[0]!;
    expect(owner.userId).toBeTruthy();
    expect(team[1]!.userId).toBeNull(); // no email, no login
    const homes = await db.select().from(schema.staffBranch).where(eq(schema.staffBranch.staffId, owner.id));
    expect(homes).toEqual([{ staffId: owner.id, branchId: branches[0]!.id, isHome: true }]);

    const subs = await db.select().from(schema.garageSubscription).where(eq(schema.garageSubscription.garageId, garageId));
    expect(subs).toHaveLength(1);
    expect(subs[0]!.status).toBe("trialing");
    expect(subs[0]!.price).toBe(2999_00);
    const trialDays = Math.round((subs[0]!.trialEndsAt!.getTime() - subs[0]!.currentPeriodStart.getTime()) / 864e5);
    expect(trialDays).toBe(14);

    const catalogue = await db.select().from(schema.garageService).where(eq(schema.garageService.garageId, garageId));
    expect(catalogue.map((s) => s.name).sort()).toEqual(["Periodic Service", "Wheel Alignment"]);
    const taxes = await db.select().from(schema.taxRate).where(eq(schema.taxRate.garageId, garageId));
    expect(taxes).toHaveLength(5);
    expect(taxes.filter((t) => t.isDefault)).toHaveLength(1);

    // The owner's one-time link: only its hash is stored, valid for 72 hours.
    expect(invites).toHaveLength(1);
    const token = invites[0]!.token!;
    const [v] = await db.select().from(schema.verification).where(eq(schema.verification.identifier, inviteIdentifier(owner.userId!)));
    expect(v!.value).toBe(hashInviteToken(token));
    expect(v!.value).not.toContain(token);
    expect(Math.round((v!.expiresAt.getTime() - Date.now()) / 36e5)).toBe(72);

    // Access as session.ts resolves it: plan modules ∩ role rights.
    const planModules = (await db.select({ key: schema.planModule.moduleKey }).from(schema.planModule).where(eq(schema.planModule.planId, planId))).map((m) => m.key);
    const access = { modules: enabledModules(planModules, []), permissions: sanitizePermissions(owner.permissions) };
    expect(can(access, "staff", "settings")).toBe(true);
    expect(can(access, "inventory", "create")).toBe(true);
    expect(can(access, "subscription", "settings")).toBe(true);
    expect(can(access, "audit", "view")).toBe(false); // not on this plan
    expect(landingPath(access)).toBe("/overview");

    const [log] = await db.select().from(schema.activityLog).where(and(eq(schema.activityLog.garageId, garageId), eq(schema.activityLog.entityType, "garage")));
    expect(log!.action).toBe("create");
    expect(log!.actorLabel).toContain("CarVolf");
  });

  it("keeps garage codes unique and cleans up logins when the create fails", async () => {
    const first = await create(input({ code: `T${stamp}`, owner: "first" }));
    expect(first.ok).toBe(true);
    const second = await create(input({ code: `T${stamp}`, owner: "second" }));
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.fieldErrors?.["basic.code"]?.[0]).toMatch(/already used/);
    // The owner user created for the failed attempt is removed again.
    expect(await directory.findByEmail(`second@${emailDomain}`)).toBeNull();

    const a = await create(input({ owner: "auto-a" }));
    const b = await create(input({ owner: "auto-b" }));
    if (!a.ok || !b.ok) throw new Error("default-code creates failed");
    expect(a.result.code).not.toBe(b.result.code);
  });

  it("refuses a GSTIN from another state and a team over the plan's staff limit", async () => {
    const wrong = { ...input({ owner: "gst" }), basic: { ...input().basic, gstin: validGstin(gstCode === "27" ? "29" : "27") } };
    const r1 = await create(wrong);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(Object.keys(r1.fieldErrors ?? {})).toContain("basic.gstin");

    const crowd = ["Asha", "Vikram", "Imran"].map((name) => ({ name, email: "", phone: "", roleKey: "technician" }));
    const r2 = await create(input({ owner: "crowd", members: crowd }));
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.fieldErrors?.["team.members"]?.[0]).toMatch(/allows 3 staff/);
  });

  it("starts a garage pending when approval is required, then approves it", async () => {
    const r = await create(input({ owner: "pending", requiresApproval: true }));
    if (!r.ok) throw new Error(JSON.stringify(r));
    expect(r.result.status).toBe("pending");
    const id = r.result.garageId;
    await expect(db.transaction((tx) => service.changeGarageStatus(tx, ctx, id, "inactive", "Testing"))).rejects.toThrow(/Approve it first/);
    const approved = await db.transaction((tx) => service.approvePendingGarage(tx, ctx, id));
    expect(approved.status).toBe("trial");
    const [g] = await db.select().from(schema.garage).where(eq(schema.garage.id, id));
    expect(g!.status).toBe("trial");
    expect(g!.approvedBy).toBe(adminId);
    await expect(db.transaction((tx) => service.approvePendingGarage(tx, ctx, id))).rejects.toThrow(/isn't waiting/);
  });

  it("deactivates a garage so the garage app refuses it, and activates it again", async () => {
    const id = garageIds[0]!;
    await db.transaction((tx) => service.changeGarageStatus(tx, ctx, id, "inactive", "Owner asked to pause"));
    const [g] = await db.select({ status: schema.garage.status }).from(schema.garage).where(eq(schema.garage.id, id));
    expect(g!.status).toBe("inactive");

    // The owner signs in: the DAL resolves the garage but assertGarage refuses it.
    const [owner] = await db
      .select({ userId: schema.staff.userId })
      .from(schema.staff)
      .where(and(eq(schema.staff.garageId, id), eq(schema.staff.employeeCode, "EMP-0001")));
    const [u] = await db.select().from(schema.user).where(eq(schema.user.id, owner!.userId!));
    session.user = { id: u!.id, name: u!.name, email: u!.email };
    const { assertGarage, getContext, ForbiddenError } = await import("@/server/auth/session");
    const seen = await getContext();
    expect(seen?.garage?.id).toBe(id);
    expect(seen?.garage?.status).toBe("inactive");
    await expect(assertGarage()).rejects.toBeInstanceOf(ForbiddenError);
    session.user = null;

    await expect(db.transaction((tx) => service.changeGarageStatus(tx, ctx, id, "suspended"))).rejects.toThrow(/reason/);
    const back = await db.transaction((tx) => service.changeGarageStatus(tx, ctx, id, "active"));
    expect(back.status).toBe("trial"); // matches the live trial subscription
  });

  it("export refuses anyone outside the console and serves CSV to a console user", async () => {
    const { GET } = await import("@/app/admin/garages/export/route");
    const req = () => new Request("http://localhost/admin/garages/export?status=trial");

    session.user = null;
    expect((await GET(req())).status).toBe(403);

    session.user = { id: outsiderId, name: "Garage Person", email: `${outsiderId}@example.test` };
    expect((await GET(req())).status).toBe(403);

    session.user = { id: adminId, name: "CarVolf Admin", email: `${adminId}@example.test` };
    const ok = await GET(req());
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("text/csv");
    const body = await ok.text();
    expect(body.split("\r\n")[0]).toContain("Code,Garage,Status,Owner");
    session.user = null;
  });
});
