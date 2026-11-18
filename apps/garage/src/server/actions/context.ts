"use server";

import { cookies } from "next/headers";
import { BRANCH_COOKIE, GARAGE_COOKIE, getContext } from "@/server/auth/session";

const COOKIE = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 };

/** Switch the header branch. Only branches the user can see are accepted. */
export async function setActiveBranch(branchId: string) {
  const ctx = await getContext();
  if (!ctx?.branches.some((b) => b.id === branchId)) return { ok: false as const };
  (await cookies()).set(BRANCH_COOKIE, branchId, COOKIE);
  return { ok: true as const };
}

/** Switch garage for people who work at more than one. */
export async function setActiveGarage(garageId: string) {
  const ctx = await getContext();
  if (!ctx?.memberships.some((m) => m.garageId === garageId)) return { ok: false as const };
  const store = await cookies();
  store.set(GARAGE_COOKIE, garageId, COOKIE);
  store.delete(BRANCH_COOKIE);
  return { ok: true as const };
}
