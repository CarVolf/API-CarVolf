import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

/* Settings → Workflow is CarVolf's setting: garage admins can't change it; support mode can. */

const url = process.env.TEST_DATABASE_URL;

const auth = vi.hoisted(() => ({ ctx: null as unknown }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return {
    ForbiddenError,
    assertCan: async (module: string, right: string) => {
      const c = auth.ctx as { access: { permissions: Record<string, string[]> } };
      if (!c.access.permissions[module]?.includes(right)) throw new ForbiddenError("You don't have access to this.");
      return c;
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, updateTag: () => undefined, cacheLife: () => undefined, cacheTag: () => undefined }));

describe.skipIf(!url)("workflow settings (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const userId = `wf-${stamp}`;
  let garageId = "";

  const ctx = (support: boolean) => ({
    user: { id: userId, name: "Owner", email: `${userId}@example.test` },
    garage: { id: garageId, name: "Workflow Garage", code: `WFG${stamp}`, status: "active" },
    staff: { id: "00000000-0000-7000-8000-000000000002", name: "Owner", roleKey: "garage_admin", roleName: "Garage Admin" },
    branch: null,
    access: { modules: ["settings", "check_in", "inspections", "qc"], permissions: { settings: ["view", "edit", "settings"] } },
    support,
    platform: support ? { role: "super_admin", areas: [] } : null,
  });
  const stored = async () =>
    (await db.select({ value: schema.garageSetting.value }).from(schema.garageSetting).where(and(eq(schema.garageSetting.garageId, garageId), eq(schema.garageSetting.key, "workflow"))))[0]?.value ?? null;

  beforeAll(async () => {
    await db.insert(schema.user).values({ id: userId, name: "Owner", email: `${userId}@example.test` });
    const [g] = await db.insert(schema.garage).values({ code: `WFG${stamp}`, name: "Workflow Garage", status: "active" }).returning();
    garageId = g!.id;
    // Every workflow step switched on for this garage, so only the support-mode rule decides.
    await db.insert(schema.garageModuleOverride).values(["check_in", "inspections", "qc"].map((moduleKey) => ({ garageId, moduleKey, enabled: true })));
  });

  afterAll(async () => {
    if (garageId) {
      await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await pool.end();
    await (globalThis as { pool?: Pool }).pool?.end();
  });

  it("refuses a Garage Admin, even with the settings right", async () => {
    auth.ctx = ctx(false);
    const { saveWorkflowSettings } = await import("@bms-carvolf/core/features/settings/actions");
    const r = await saveWorkflowSettings({ check_in: true, inspections: false, qc: true });
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/Only CarVolf/) });
    expect(await stored()).toBeNull();
  });

  it("saves in CarVolf support mode", async () => {
    auth.ctx = ctx(true);
    const { saveWorkflowSettings } = await import("@bms-carvolf/core/features/settings/actions");
    const r = await saveWorkflowSettings({ check_in: true, inspections: false, qc: true });
    expect(r.ok).toBe(true);
    expect(await stored()).toMatchObject({ check_in: true, inspections: false, qc: true });
  });
});
