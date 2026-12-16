"use server";

import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { garage } from "@bms-carvolf/database/schema";
import { logActivity } from "../../server/audit";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { fileChangeRequest, PendingChangeError } from "../settings/change-requests";
import { garageProfileSchema, parseGarageProfile, type GarageProfileInput } from "./schemas";
import { BRAND_COLOR_NEEDS_ACTIVE, brandColorInputSchema, type BrandColorInput } from "./brand-color";
import { readBrandColor } from "./brand-color-store";

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Garage Profile. The name and GSTIN go to CarVolf approval; everything else saves directly. */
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
    legalName: v.legalName ?? null,
    pan: v.pan ?? null,
  };
  const prevProfile = parseGarageProfile(before.profile);
  const nextProfile = { owner: JSON.parse(JSON.stringify(owner)) as typeof owner, social: v.social, preferences: v.preferences };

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
      const name = await fileChangeRequest(tx, ctx, {
        entityType: "garage",
        entityId: ctx.garage.id,
        field: "name",
        label: "garage name",
        currentValue: before.name,
        requestedValue: v.name,
      });
      const gstin = await fileChangeRequest(tx, ctx, {
        entityType: "garage",
        entityId: ctx.garage.id,
        field: "gstin",
        label: "GSTIN",
        currentValue: before.gstin,
        requestedValue: v.gstin ?? null,
      });
      return [name === "filed" && "Name", gstin === "filed" && "GSTIN"].filter(Boolean) as string[];
    });
    const sent = requested.length ? `${requested.join(" and ")} change${requested.length > 1 ? "s" : ""} sent to CarVolf for approval.` : null;
    return { ok: true, data: { requested: requested.length > 0 }, message: sent ? `Saved. ${sent}` : "Garage profile saved." };
  } catch (err) {
    if (err instanceof PendingChangeError) return { ok: false, message: err.message, fieldErrors: { [err.field]: [err.message] } };
    throw err;
  }
}

/**
 * Brand colour for the staff app. Setting one needs Garage Profile edit rights and an `active`
 * subscription, checked here as well as in the UI; going back to the default only needs edit rights.
 */
export async function updateBrandColor(input: BrandColorInput): Promise<ActionResult<{ brandColor: string | null }>> {
  let ctx;
  try {
    ctx = await assertCan("garage_profile", "edit");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = brandColorInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const next = parsed.data.brandColor;

  return db.transaction(async (tx) => {
    const current = await readBrandColor(tx, ctx.garage.id);
    if (next !== null && !current.active) return { ok: false, message: BRAND_COLOR_NEEDS_ACTIVE, fieldErrors: { brandColor: [BRAND_COLOR_NEEDS_ACTIVE] } };
    if (current.saved !== next) {
      await tx.update(garage).set({ brandColor: next }).where(eq(garage.id, ctx.garage.id));
      await logActivity(tx, ctx, {
        action: "update",
        entityType: "garage",
        entityId: ctx.garage.id,
        summary: next ? `Set brand colour to ${next}` : "Reset brand colour to default",
        before: { brandColor: current.saved },
        after: { brandColor: next },
      });
    }
    return { ok: true, data: { brandColor: next }, message: next ? "Brand colour saved." : "Brand colour reset to default." };
  });
}
