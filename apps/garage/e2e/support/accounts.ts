import { readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "dotenv";
import { AUTH_DIR, ROOT } from "./config";

/*
 * Demo logins created by scripts/seed.ts (SEED_DEMO_USERS=true). The password and the email
 * domain come from .env.local at runtime and are never logged.
 */

export type RoleKey = "owner" | "advisor" | "technician" | "accountant" | "qc" | "superadmin" | "areaAdmin";

const LOCAL_PART: Record<RoleKey, string | null> = {
  owner: null, // SEED_OWNER_EMAIL itself
  advisor: "advisor",
  technician: "technician",
  accountant: "accounts",
  qc: "qc",
  superadmin: "superadmin",
  areaAdmin: "e2e-admin", // created by scripts/e2e-fixtures.ts: CarVolf Admin, Garages area only
};

export const ROLE_LABEL: Record<RoleKey, string> = {
  owner: "Garage Admin",
  advisor: "Service Advisor",
  technician: "Technician",
  accountant: "Accountant",
  qc: "QC Inspector",
  superadmin: "Super Admin",
  areaAdmin: "CarVolf Admin (Garages only)",
};

export const ROLES = Object.keys(LOCAL_PART) as RoleKey[];

function localEnv(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const file of [".env", ".env.local"]) {
    try {
      Object.assign(vars, parse(readFileSync(path.join(ROOT, file))));
    } catch {
      // optional file
    }
  }
  return { ...vars, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("SEED_")).map(([k, v]) => [k, v ?? ""])) };
}

export function credentials(role: RoleKey): { email: string; password: string } {
  const env = localEnv();
  const owner = env.SEED_OWNER_EMAIL;
  const password = env.SEED_OWNER_PASSWORD;
  if (!owner || !password) throw new Error("Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD in .env.local for E2E logins.");
  const local = LOCAL_PART[role];
  return { email: local ? `${local}@${owner.split("@")[1]}` : owner, password };
}

export function storageState(role: RoleKey): string {
  return path.join(AUTH_DIR, `${role}.json`);
}
