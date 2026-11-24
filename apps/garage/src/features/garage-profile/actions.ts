"use server";

import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { garage } from "@/server/db/schema";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { fileChangeRequest, PendingChangeError } from "@/features/settings/change-requests";
import { garageProfileSchema, parseGarageProfile, type GarageProfileInput } from "./schemas";

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Garage Profile. The name goes to CarVolf approval; everything else saves directly. */
export async function updateGarageProfile(input: GarageProfileInput): Promise<ActionResult<{ requested: boolean }>> {
  let ctx;
  try {
    ctx = await assertCan("garage_profile", "edit");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = garageProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;

  const [before] = await db.select().from(garage).where(eq(garage.id, ctx.garage.id));
  if (!before) return { ok: false, message: "This garage no longer exists." };

  const owner = { name: v.owner.name, phone: v.owner.phone, email: v.owner.email, designation: v.owner.designation };
  const profile = {
    ...(before.profile ?? {}),
    owner,
    services: v.services,
    hours: v.hours,
    social: v.social,
    preferences: v.preferences,
  };
  const columns = {
    tagline: v.tagline ?? null,
    description: v.description ?? null,
    phone: v.phone ?? null,
    email: v.email ?? null,
    website: v.website ?? null,
    establishedYear: v.establishedYear ?? null,
    type: v.businessType,
  };
  const prevProfile = parseGarageProfile(before.profile);
  const nextProfile = { owner: JSON.parse(JSON.stringify(owner)) as typeof owner, services: v.services, hours: v.hours, social: v.social, preferences: v.preferences };

  const after: Record<string, unknown> = {};
  const prev: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(columns)) {
    if (!same(val, before[k as keyof typeof before])) {
      after[k] = val;
      prev[k] = before[k as keyof typeof before];
    }
  }
  for (const [k, val] of Object.entries(nextProfile)) {
    if (!same(val, prevProfile[k as keyof typeof prevProfile])) {
      after[k] = val;
      prev[k] = prevProfile[k as keyof typeof prevProfile];
    }
  }

  try {
    const requested = await db.transaction(async (tx) => {
      if (Object.keys(after).length) {
        await tx
          .update(garage)
          .set({ ...columns, profile })
          .where(eq(garage.id, ctx.garage.id));
        await logActivity(tx, ctx, { action: "update", entityType: "garage", entityId: ctx.garage.id, summary: "Updated garage profile", before: prev, after });
      }
      const r = await fileChangeRequest(tx, ctx, {
        entityType: "garage",
        entityId: ctx.garage.id,
        field: "name",
        label: "garage name",
        currentValue: before.name,
        requestedValue: v.name,
      });
      return r === "filed";
    });
    return { ok: true, data: { requested }, message: requested ? "Saved. Name change sent to CarVolf for approval." : "Garage profile saved." };
  } catch (err) {
    if (err instanceof PendingChangeError) return { ok: false, message: err.message, fieldErrors: { name: [err.message] } };
    throw err;
  }
}
