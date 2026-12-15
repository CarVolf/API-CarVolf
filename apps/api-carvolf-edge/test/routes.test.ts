import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/index";
import type { Env } from "../src/env";

/*
 * The public reference routes, run through the Hono app against Miniflare's D1 with the migrations
 * and seed/reference-data.sql loaded, as `pnpm db:reset:local` builds it.
 */
const appDir = path.resolve(import.meta.dirname, "..");
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let env: Env;

const get = async (p: string) => {
  const res = await app.request(p, {}, env);
  return { res, body: (await res.json()) as { data?: { items: Record<string, unknown>[] }; error?: { code: string } } };
};

beforeAll(async () => {
  proxy = await getPlatformProxy<{ DB: D1Database }>({ configPath: path.join(appDir, "wrangler.jsonc"), persist: false });
  const d1 = proxy.env.DB;
  const dir = path.join(appDir, "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const stmts = readFileSync(path.join(dir, f), "utf8").split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);
    await d1.batch(stmts.map((s) => d1.prepare(s)));
  }
  const seed = readFileSync(path.join(appDir, "seed", "reference-data.sql"), "utf8")
    .split("\n")
    .filter((l) => l.startsWith("INSERT"));
  for (let i = 0; i < seed.length; i += 200) await d1.batch(seed.slice(i, i + 200).map((s) => d1.prepare(s)));
  // A plan hidden from garages and an archived one: neither may appear publicly.
  await d1.batch([
    d1.prepare("insert into plan (id, code, name, is_public, is_active) values ('hidden-plan', 'internal', 'Internal Pilot', 0, 1)"),
    d1.prepare("insert into plan (id, code, name, is_public, is_active, archived_at) values ('old-plan', 'legacy', 'Legacy', 1, 1, 1700000000000)"),
  ]);
  env = { DB: d1, APP_ENV: "test" };
}, 120_000);

afterAll(async () => {
  await proxy?.dispose();
});

describe("GET /api/v1/states", () => {
  it("lists every state and union territory by name, with GST codes", async () => {
    const { res, body } = await get("/api/v1/states");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const items = body.data!.items;
    expect(items).toHaveLength(36);
    expect(items[0]).toEqual({ id: expect.any(String), name: "Andaman and Nicobar Islands", code: "AN", gstCode: "35", isUnionTerritory: true });
    expect(items.find((s) => s.code === "MH")).toMatchObject({ name: "Maharashtra", gstCode: "27", isUnionTerritory: false });
    expect(items.map((s) => s.name)).toEqual([...items.map((s) => s.name as string)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });
});

describe("GET /api/v1/plans", () => {
  it("lists only active, public, unarchived plans in display order", async () => {
    const { res, body } = await get("/api/v1/plans");
    expect(res.status).toBe(200);
    expect(body.data!.items.map((p) => p.code)).toEqual(["free", "professional", "business", "enterprise"]);
  });

  it("shows prices in paise, null for contact sales, and the plan's modules", async () => {
    const items = (await get("/api/v1/plans")).body.data!.items;
    expect(items.find((p) => p.code === "professional")).toMatchObject({ priceMonthly: 299900, maxBranches: 1, isPopular: true });
    expect(items.find((p) => p.code === "enterprise")).toMatchObject({ priceMonthly: null, maxBranches: null });
    const modules = items.find((p) => p.code === "free")!.modules as { key: string; label: string }[];
    expect(modules.length).toBeGreaterThan(0);
    expect(modules[0]).toEqual({ key: expect.any(String), label: expect.any(String) });
  });

  it("keeps internal plan fields out of the public response", async () => {
    const [first] = (await get("/api/v1/plans")).body.data!.items;
    for (const field of ["isPublic", "isActive", "archivedAt", "liveGarages", "sortOrder", "createdAt", "updatedAt"]) expect(first).not.toHaveProperty(field);
  });
});

describe("other paths", () => {
  it("answers 404 in the API's error envelope", async () => {
    const { res, body } = await get("/api/v1/customers");
    expect(res.status).toBe(404);
    expect(body.error?.code).toBe("not_found");
  });
});
