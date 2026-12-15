/**
 * Shared master data: locations, vehicle master, service master, parts taxonomy and plans.
 * Idempotent (insert … on conflict do nothing). Used by scripts/seed.ts (development) and
 * scripts/bootstrap-production.ts (first production setup). Contains no demo data.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import type { Db } from "@bms-carvolf/core/server/db";
import * as s from "@bms-carvolf/database/schema";
import { PLAN_MODULE_DEFAULTS } from "@bms-carvolf/config/modules";

type VehicleSeed = { name: string; country: string | null; type: string | null; status: string; models: { name: string; body: string | null; status: string; variants: { name: string; fuel: string | null; status: string }[] }[] };
type ServiceSeed = { name: string; services: { name: string; price: number; time: string }[] };
type LocationSeed = { name: string; code: string; gstCode: string; isUnionTerritory: boolean; cities: string[] };
export type InventorySeed = {
  categories: { name: string; hsn: string; rate: number }[];
  brands: { name: string; oem: boolean }[];
  parts: { no: string; name: string; category: string; brand: string; unit: string; hsn: string; buy: number; sell: number; mrp: number; reorder: number; qty: number; fits: string[] }[];
  suppliers: { name: string; type: string; phone: string; terms: number; contact: string }[];
};

const SEGMENT: Record<string, "mass_market" | "premium" | "luxury" | "performance" | "ev" | "other"> = {
  "Mass Market": "mass_market", Premium: "premium", Luxury: "luxury", Performance: "performance", EV: "ev",
};
const FUEL: Record<string, "petrol" | "diesel" | "cng" | "electric" | "hybrid"> = {
  Petrol: "petrol", Diesel: "diesel", CNG: "cng", Electric: "electric", Hybrid: "hybrid",
};

/** The prototype's variants don't record transmission; infer it from the trim name. */
function inferTransmission(name: string, fuel: string): "manual" | "automatic" | "amt" | "cvt" | "dct" | "imt" {
  const n = name.toUpperCase();
  if (/\bDCT\b|\bDSG\b/.test(n)) return "dct";
  if (/\bCVT\b|\bIVT\b/.test(n)) return "cvt";
  if (/\bAMT\b|\bAGS\b/.test(n)) return "amt";
  if (/\bIMT\b/.test(n)) return "imt";
  if (/\bAT\b|AUTOMATIC|\bTC\b/.test(n) || fuel === "electric") return "automatic";
  return "manual";
}

/** "30 min" | "1 hr" | "2 hrs" | "1 day" → minutes (a working day is 8 hours). */
function toMinutes(time: string): number {
  const [num, unit = ""] = time.trim().split(/\s+/);
  const n = Number(num);
  if (unit.startsWith("min")) return n;
  if (unit.startsWith("hr")) return n * 60;
  if (unit.startsWith("day")) return n * 8 * 60;
  return 60;
}

// The seed data moved with the server code to packages/core. Scripts run from apps/garage, as before.
const SEED_DATA = path.resolve(process.cwd(), "../../packages/core/src/server/db/seed/data");
export const loadSeedFile = <T,>(file: string): T => JSON.parse(readFileSync(path.join(SEED_DATA, file), "utf8")) as T;

export async function loadMasters(db: Db): Promise<void> {
  // ---------- Locations ----------
  const locations = loadSeedFile<LocationSeed[]>("locations.json");
  for (const st of locations) {
    await db.insert(s.state).values({ name: st.name, code: st.code, gstCode: st.gstCode, isUnionTerritory: st.isUnionTerritory }).onConflictDoNothing();
    const [row] = await db.select({ id: s.state.id }).from(s.state).where(eq(s.state.code, st.code));
    if (st.cities.length) {
      await db.insert(s.city).values(st.cities.map((name) => ({ stateId: row!.id, name }))).onConflictDoNothing();
    }
  }
  console.log(`Locations: ${locations.length} states/UTs`);

  // ---------- Vehicle master ----------
  const makes = loadSeedFile<VehicleSeed[]>("vehicle-master.json");
  let variants = 0;
  for (const mk of makes) {
    await db.insert(s.vehicleMake).values({ name: mk.name, country: mk.country, segment: SEGMENT[mk.type ?? ""] ?? "other", status: mk.status === "Inactive" ? "inactive" : "active" }).onConflictDoNothing();
    const [make] = await db.select({ id: s.vehicleMake.id }).from(s.vehicleMake).where(eq(s.vehicleMake.name, mk.name));
    for (const md of mk.models) {
      const status = md.status === "Upcoming" ? "upcoming" : md.status === "Inactive" ? "inactive" : "active";
      await db.insert(s.vehicleModel).values({ makeId: make!.id, name: md.name, bodyType: md.body?.toLowerCase() ?? null, status }).onConflictDoNothing();
      const [model] = await db.select({ id: s.vehicleModel.id }).from(s.vehicleModel).where(and(eq(s.vehicleModel.makeId, make!.id), eq(s.vehicleModel.name, md.name)));
      const rows = md.variants.map((v) => {
        const fuel = FUEL[v.fuel ?? "Petrol"] ?? "petrol";
        return { modelId: model!.id, name: v.name, fuel, transmission: inferTransmission(v.name, fuel) };
      });
      if (rows.length) {
        await db.insert(s.vehicleVariant).values(rows).onConflictDoNothing();
        variants += rows.length;
      }
    }
  }
  console.log(`Vehicle master: ${makes.length} makes, ${variants} variants`);

  // ---------- Service master ----------
  const categories = loadSeedFile<ServiceSeed[]>("service-master.json");
  for (const [i, cat] of categories.entries()) {
    await db.insert(s.serviceCategory).values({ name: cat.name, sortOrder: i }).onConflictDoNothing();
    const [c] = await db.select({ id: s.serviceCategory.id }).from(s.serviceCategory).where(eq(s.serviceCategory.name, cat.name));
    await db
      .insert(s.serviceMaster)
      .values(cat.services.map((svc) => ({ categoryId: c!.id, name: svc.name, sacCode: "9987", defaultPrice: svc.price * 100, defaultMinutes: toMinutes(svc.time), taxRate: 1800 })))
      .onConflictDoNothing();
  }
  console.log(`Service master: ${categories.length} categories`);

  // ---------- Parts taxonomy (shared) ----------
  const inventory = loadSeedFile<InventorySeed>("inventory.json");
  await db.insert(s.partCategoryMaster).values(inventory.categories.map((c) => ({ name: c.name, hsnCode: c.hsn, defaultTaxRate: c.rate }))).onConflictDoNothing();
  await db.insert(s.partBrandMaster).values(inventory.brands.map((b) => ({ name: b.name, isOem: b.oem }))).onConflictDoNothing();
  console.log(`Parts taxonomy: ${inventory.categories.length} categories, ${inventory.brands.length} brands`);

  // ---------- Plans ----------
  const PLANS = [
    { code: "free", name: "Free", priceMonthly: 0, priceYearly: 0, maxBranches: 1, maxStaff: 5, maxVehiclesPerMonth: 30, sortOrder: 0 },
    { code: "professional", name: "Professional", priceMonthly: 2999_00, priceYearly: 2490_00, maxBranches: 1, maxStaff: 15, maxVehiclesPerMonth: 500, isPopular: true, sortOrder: 1 },
    { code: "business", name: "Business", priceMonthly: 4999_00, priceYearly: 4150_00, maxBranches: 5, maxStaff: 50, maxVehiclesPerMonth: 2500, sortOrder: 2 },
    { code: "enterprise", name: "Enterprise", priceMonthly: null, priceYearly: null, maxBranches: null, maxStaff: null, maxVehiclesPerMonth: null, sortOrder: 3 },
  ];
  for (const p of PLANS) {
    await db.insert(s.plan).values(p).onConflictDoNothing();
    const [row] = await db.select({ id: s.plan.id }).from(s.plan).where(eq(s.plan.code, p.code));
    await db.insert(s.planModule).values(PLAN_MODULE_DEFAULTS[p.code]!.map((moduleKey) => ({ planId: row!.id, moduleKey }))).onConflictDoNothing();
  }
  console.log(`Plans: ${PLANS.map((p) => p.code).join(", ")}`);
}
