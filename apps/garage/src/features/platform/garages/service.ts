import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import {
  account,
  branch,
  city,
  customer,
  garage,
  invoice,
  job,
  part,
  payment,
  platformAdmin,
  purchaseOrder,
  session,
  staff,
  state,
  stockMovement,
  supplier,
  user,
  vehicle,
  vehicleOwnership,
  verification,
} from "@/server/db/schema";
import type { Tx } from "@/server/db/types";
import { logPlatformActivity } from "@/server/platform-audit";
import type { PlatformContext } from "@/server/auth/session";
import { garageStatusFor } from "@/features/subscription/rules";
import { liveSubscription } from "@/features/subscription/usage";
import { garageStatus } from "@/config/status";
import { temporaryPassword } from "@/lib/temporary-password";
import { inviteIdentifier } from "@/features/staff/invite-token";
import { ownerStaff } from "@/features/platform/provision";
import type { GarageDetailsValues } from "./schemas";

/*
 * Garage lifecycle changes made by the console, in the caller's transaction with the audit row.
 * requireGarage / assertGarage only let "trial" and "active" garages in, so inactive and
 * suspended garages are blocked everywhere in the garage app.
 */

export class GarageStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GarageStatusError";
  }
}

async function lock(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: garage.id, name: garage.name, code: garage.code, status: garage.status })
    .from(garage)
    .where(and(eq(garage.id, id), isNull(garage.deletedAt)))
    .for("update");
  if (!row) throw new GarageStatusError("This garage no longer exists.");
  return row;
}

/** Pending → trial or active, matching the live subscription. */
export async function approvePendingGarage(tx: Tx, ctx: PlatformContext, id: string): Promise<{ name: string; status: "trial" | "active" }> {
  const g = await lock(tx, id);
  if (g.status !== "pending") throw new GarageStatusError(`${g.name} isn't waiting for approval.`);
  const next = garageStatusFor(await liveSubscription(tx, id));
  await tx.update(garage).set({ status: next, approvedAt: new Date(), approvedBy: ctx.user.id }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "approve",
    entityType: "garage",
    entityId: id,
    summary: `Approved ${g.name} (${g.code})`,
    before: { status: g.status },
    after: { status: next },
  });
  return { name: g.name, status: next };
}

/** Activate (back to trial/active), deactivate or suspend. A reason is required to block a garage. */
export async function changeGarageStatus(
  tx: Tx,
  ctx: PlatformContext,
  id: string,
  status: "active" | "inactive" | "suspended",
  reason?: string,
): Promise<{ name: string; status: string }> {
  if (status !== "active" && !reason) throw new GarageStatusError("Enter a reason.");
  const g = await lock(tx, id);
  if (g.status === "pending") throw new GarageStatusError(`${g.name} is waiting for approval. Approve it first.`);
  const already = status === "active" ? g.status === "trial" || g.status === "active" : g.status === status;
  if (already) throw new GarageStatusError(`${g.name} is already ${garageStatus[g.status].label.toLowerCase()}.`);
  const next = status === "active" ? garageStatusFor(await liveSubscription(tx, id)) : status;
  await tx.update(garage).set({ status: next }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "status_change",
    entityType: "garage",
    entityId: id,
    summary: `${status === "active" ? "Activated" : status === "inactive" ? "Deactivated" : "Suspended"} ${g.name}${reason ? `: ${reason}` : ""}`,
    before: { status: g.status },
    after: { status: next, reason: reason ?? null },
  });
  return { name: g.name, status: next };
}

// ---------- Edit Details ----------

/** A details change the form can show next to a field ("basic" field names, as in the form). */
export class GarageDetailsError extends Error {
  constructor(
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "GarageDetailsError";
  }
}

/**
 * Profile and primary-branch address, changed directly by CarVolf (no approval request).
 * Pending change requests for the same fields are left alone: the approval screen already
 * flags a request as stale when the live value moved after it was filed.
 */
export async function updateGarageDetails(tx: Tx, ctx: PlatformContext, id: string, v: GarageDetailsValues): Promise<{ name: string }> {
  const [g] = await tx.select().from(garage).where(and(eq(garage.id, id), isNull(garage.deletedAt))).for("update");
  if (!g) throw new GarageStatusError("This garage no longer exists.");
  const [main] = await tx
    .select()
    .from(branch)
    .where(and(eq(branch.garageId, id), eq(branch.isPrimary, true), isNull(branch.deletedAt)))
    .for("update");

  const errors: Record<string, string[]> = {};
  const [st] = await tx.select({ id: state.id, name: state.name, gstCode: state.gstCode }).from(state).where(eq(state.id, v.stateId));
  if (!st) errors.stateId = ["Choose a state from the list."];
  if (v.cityId) {
    const [c] = await tx.select({ id: city.id }).from(city).where(and(eq(city.id, v.cityId), eq(city.stateId, v.stateId)));
    if (!c) errors.cityId = ["Choose a city in the selected state."];
  }
  if (st && v.gstin && v.gstin.slice(0, 2) !== st.gstCode) {
    errors.gstin = [`This GSTIN is registered in another state. GSTINs in ${st.name} start with ${st.gstCode}.`];
  }
  if (Object.keys(errors).length) throw new GarageDetailsError("Check the highlighted fields.", errors);

  const profile = {
    name: v.name,
    legalName: v.legalName ?? null,
    type: v.type,
    gstin: v.gstin ?? null,
    pan: v.pan ?? null,
    phone: v.phone,
    email: v.email ?? null,
    website: v.website ?? null,
  };
  const address = {
    addressLine1: v.addressLine1,
    addressLine2: v.addressLine2 ?? null,
    stateId: v.stateId,
    cityId: v.cityId ?? null,
    pincode: v.pincode ?? null,
  };
  const beforeProfile = Object.fromEntries(Object.keys(profile).map((k) => [k, g[k as keyof typeof profile] ?? null]));
  const beforeAddress = main ? Object.fromEntries(Object.keys(address).map((k) => [k, main[k as keyof typeof address] ?? null])) : null;
  const changed = (before: Record<string, unknown> | null, after: Record<string, unknown>) =>
    Object.keys(after).filter((k) => (before?.[k] ?? null) !== (after[k] ?? null));
  const profileChanges = changed(beforeProfile, profile);
  const addressChanges = main ? changed(beforeAddress, address) : [];
  if (!profileChanges.length && !addressChanges.length) throw new GarageDetailsError("Nothing changed.");

  if (profileChanges.length) await tx.update(garage).set({ ...profile, updatedAt: new Date() }).where(eq(garage.id, id));
  if (main) {
    // The primary branch carries the garage GSTIN unless the garage gave it its own.
    const branchGstin = main.gstin === g.gstin ? profile.gstin : main.gstin;
    if (addressChanges.length || branchGstin !== main.gstin) {
      await tx.update(branch).set({ ...address, gstin: branchGstin, updatedAt: new Date() }).where(and(eq(branch.id, main.id), eq(branch.garageId, id)));
    }
  }

  const pick = (o: Record<string, unknown> | null, keys: string[]) => (o ? Object.fromEntries(keys.map((k) => [k, o[k] ?? null])) : null);
  await logPlatformActivity(tx, ctx, id, {
    action: "update",
    entityType: "garage",
    entityId: id,
    summary: `Edited details of ${profile.name} (${g.code})`,
    before: { ...pick(beforeProfile, profileChanges), ...pick(beforeAddress, addressChanges) },
    after: { ...pick(profile, profileChanges), ...pick(address, addressChanges) },
  });
  return { name: profile.name };
}

// ---------- Archive, Restore, Erase ----------

/** The typed confirmation didn't match the garage code; the dialog shows it under that field. */
export class ConfirmCodeError extends GarageStatusError {}

function confirmMatches(typed: string, code: string, name: string) {
  if (typed !== code.toUpperCase()) throw new ConfirmCodeError(`That isn't ${name}'s garage code. Type ${code} to confirm.`);
}

/**
 * Archive: the garage leaves the console lists and nobody at it can sign in (the session
 * lookup skips archived garages). Data, plan and team stay exactly as they were, so
 * Restore brings it back unchanged.
 */
export async function archiveGarage(tx: Tx, ctx: PlatformContext, id: string, confirmCode: string, reason: string): Promise<{ name: string }> {
  const g = await lock(tx, id);
  confirmMatches(confirmCode, g.code, g.name);
  await tx.update(garage).set({ deletedAt: new Date() }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "archive",
    entityType: "garage",
    entityId: id,
    summary: `Archived ${g.name} (${g.code}): ${reason}`,
    before: { archived: false },
    after: { archived: true, reason },
  });
  return { name: g.name };
}

async function lockArchived(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: garage.id, name: garage.name, code: garage.code })
    .from(garage)
    .where(and(eq(garage.id, id), isNotNull(garage.deletedAt)))
    .for("update");
  if (!row) throw new GarageStatusError("This garage isn't archived. Archive it first.");
  return row;
}

export async function restoreGarage(tx: Tx, ctx: PlatformContext, id: string, confirmCode: string): Promise<{ name: string }> {
  const g = await lockArchived(tx, id);
  confirmMatches(confirmCode, g.code, g.name);
  await tx.update(garage).set({ deletedAt: null }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "status_change",
    entityType: "garage",
    entityId: id,
    summary: `Restored ${g.name} (${g.code}) from the archive`,
    before: { archived: true },
    after: { archived: false },
  });
  return { name: g.name };
}

/**
 * Erase: deletes an archived garage and everything it owns, in one transaction. Rows whose
 * links block a delete (jobs, invoices and payments point at customers, branches and parts)
 * go first, in dependency order; the garage delete then cascades through the rest. Logins
 * that belonged only to this garage are deleted too; anyone who also works at another
 * garage or in the CarVolf console keeps their login. Cannot be undone except from a
 * database backup.
 */
export async function eraseGarage(tx: Tx, ctx: PlatformContext, id: string, confirmCode: string): Promise<{ name: string; code: string; logins: number }> {
  const g = await lockArchived(tx, id);
  confirmMatches(confirmCode, g.code, g.name);

  // Logins used only here: staff of this garage with no other garage and no console access.
  // Correlated subqueries name the outer column in full ("user"."id"); see CLAUDE.md.
  const onlyHere = await tx
    .selectDistinct({ id: user.id })
    .from(user)
    .innerJoin(staff, and(eq(staff.userId, user.id), eq(staff.garageId, id)))
    .where(
      and(
        sql`not exists (select 1 from "staff" "other" where "other"."user_id" = "user"."id" and "other"."garage_id" <> ${id})`,
        sql`not exists (select 1 from ${platformAdmin} where ${platformAdmin.userId} = "user"."id")`,
      ),
    );

  // tenant-scope: every delete below is scoped to this one garage id.
  await tx.delete(payment).where(eq(payment.garageId, id));
  await tx.delete(invoice).where(eq(invoice.garageId, id));
  await tx.delete(stockMovement).where(eq(stockMovement.garageId, id));
  await tx.delete(purchaseOrder).where(eq(purchaseOrder.garageId, id));
  await tx.delete(job).where(eq(job.garageId, id));
  await tx.delete(vehicleOwnership).where(eq(vehicleOwnership.garageId, id));
  await tx.delete(vehicle).where(eq(vehicle.garageId, id));
  await tx.delete(customer).where(eq(customer.garageId, id));
  await tx.delete(part).where(eq(part.garageId, id));
  await tx.delete(supplier).where(eq(supplier.garageId, id));
  await tx.delete(garage).where(eq(garage.id, id));
  if (onlyHere.length) await tx.delete(user).where(inArray(user.id, onlyHere.map((u) => u.id)));

  // The garage's own trail went with it; this platform-level entry records the erase.
  await logPlatformActivity(tx, ctx, null, {
    action: "delete",
    entityType: "garage",
    entityId: id,
    summary: `Erased ${g.name} (${g.code}) and all its data${onlyHere.length ? `, with ${onlyHere.length} ${onlyHere.length === 1 ? "login" : "logins"} used only there` : ""}`,
    before: { name: g.name, code: g.code },
    after: null,
  });
  return { name: g.name, code: g.code, logins: onlyHere.length };
}

// ---------- Temporary password ----------

/**
 * Gives the garage owner a temporary password that CarVolf reads out or sends to them. They
 * must replace it at their next sign-in (user.must_change_password; every guard in
 * session.ts enforces it). Existing sessions are signed out and any unused set-password link
 * stops working. Refused for someone who is also a CarVolf admin: console logins are managed
 * under Admin Users, not through a garage.
 */
export async function setOwnerTemporaryPassword(
  tx: Tx,
  ctx: PlatformContext,
  garageId: string,
  hash: (password: string) => Promise<string>,
): Promise<{ name: string; email: string; password: string }> {
  const [g] = await tx.select({ id: garage.id }).from(garage).where(and(eq(garage.id, garageId), isNull(garage.deletedAt)));
  if (!g) throw new GarageStatusError("This garage no longer exists.");
  const owner = await ownerStaff(tx, garageId);
  if (!owner) throw new GarageStatusError("This garage has no active Garage Admin.");
  if (!owner.userId) throw new GarageStatusError(`${owner.name} has no login yet. Use New Owner Link to create one first.`);
  const [u] = await tx.select({ id: user.id, email: user.email }).from(user).where(eq(user.id, owner.userId)).for("update");
  if (!u) throw new GarageStatusError(`${owner.name} has no login yet. Use New Owner Link to create one first.`);
  const [consoleAdmin] = await tx.select({ id: platformAdmin.id }).from(platformAdmin).where(eq(platformAdmin.userId, u.id));
  if (consoleAdmin) throw new GarageStatusError(`${owner.name} is also a CarVolf admin. Manage their login from Admin Users.`);

  const password = temporaryPassword();
  const hashed = await hash(password);
  const [credential] = await tx
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")));
  if (credential) await tx.update(account).set({ password: hashed, updatedAt: new Date() }).where(eq(account.id, credential.id));
  else await tx.insert(account).values({ id: randomUUID(), accountId: u.id, providerId: "credential", userId: u.id, password: hashed });
  await tx.update(user).set({ mustChangePassword: true }).where(eq(user.id, u.id));
  await tx.delete(session).where(eq(session.userId, u.id));
  await tx.delete(verification).where(eq(verification.identifier, inviteIdentifier(u.id)));
  // The garage sees who did this and when; the password itself is never stored or logged.
  await logPlatformActivity(tx, ctx, garageId, {
    action: "update",
    entityType: "staff",
    entityId: owner.id,
    summary: `Set a temporary password for ${owner.name}; they must change it at next sign-in`,
  });
  return { name: owner.name, email: u.email, password };
}
