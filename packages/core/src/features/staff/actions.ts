"use server";

import { countsTowardStaffLimit } from "./plan-count";
import { emailInvite, emailPasswordReset, linkNote } from "../../server/email/accounts";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "../../server/db";
import { branch, documentSequence, platformAdmin, role, staff, staffBranch, verification } from "@bms-carvolf/database/schema";
import type { Tx } from "../../server/db/types";
import { allocateNumber } from "../../server/db/sequence";
import { logActivity } from "../../server/audit";
import { auth } from "../../server/auth/auth";
import { assertCan, ForbiddenError, type GarageContext } from "../../server/auth/session";
import { revokeLostGarageAccess } from "../../server/auth/revoke";
import { can, sanitizePermissions, staffPermissions } from "@bms-carvolf/authorization/access";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { garageAppUrl } from "../../env";
import { hashInviteToken, INVITE_TTL_MS, inviteIdentifier, newInviteToken, setPasswordUrl } from "./invite-token";
import { adminCandidates, staffHeadcount } from "./queries";
import { ADMIN_ROLE_KEY, adminChangeRefusal, atStaffLimit, breaksLastAdmin, canManageRole } from "./rules";
import { staffSchema, type LoginLink, type StaffInput, type StaffValues } from "./schemas";
import { limitByUser, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { isUuid, GONE_RESULT } from "../../lib/validation";

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const LAST_ADMIN = "At least one active Garage Admin with a login must remain. Give another person that role first.";

function actorOf(ctx: GarageContext) {
  return {
    permissions: ctx.access.permissions,
    hasStaffSettings: can(ctx.access, "staff", "settings"),
    isGarageAdmin: ctx.staff?.roleKey === ADMIN_ROLE_KEY,
  };
}

/** Start the employee series after the highest code already in use (the seed wrote EMP-0001.. directly; new codes are CVG001_0001). */
async function alignEmployeeSequence(tx: Tx, garageId: string) {
  const maxUsed = sql<number>`coalesce((select max(substring(${staff.employeeCode} from '^(?:EMP-|[A-Z0-9-]+_)([0-9]+)$')::bigint) from ${staff} where ${staff.garageId} = ${garageId}), 0) + 1`;
  await tx
    .insert(documentSequence)
    .values({ garageId, kind: "employee", period: "", nextValue: maxUsed })
    .onConflictDoUpdate({
      target: [documentSequence.garageId, documentSequence.kind, documentSequence.period],
      set: { nextValue: sql`greatest(${documentSequence.nextValue}, excluded.next_value)` },
    });
}

/** Role, branches and manager must belong to this garage. Returns field errors, if any. */
async function checkReferences(garageId: string, v: StaffValues, selfId?: string) {
  const errors: Record<string, string[]> = {};
  const [r] = await db.select({ id: role.id, key: role.key, permissions: role.permissions }).from(role).where(and(eq(role.id, v.roleId), eq(role.garageId, garageId)));
  if (!r) errors.roleId = ["Choose a role from this garage."];
  const found = await db
    .select({ id: branch.id })
    .from(branch)
    .where(and(eq(branch.garageId, garageId), isNull(branch.deletedAt), inArray(branch.id, v.branchIds)));
  if (found.length !== new Set(v.branchIds).size) errors.branchIds = ["One of the selected branches no longer exists."];
  if (v.reportingToId) {
    if (v.reportingToId === selfId) errors.reportingToId = ["A person can't report to themselves."];
    const [m] = await db
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.id, v.reportingToId), eq(staff.garageId, garageId), isNull(staff.deletedAt)));
    if (!m) errors.reportingToId = ["Choose a manager from this garage."];
  }
  return { errors, role: r ? { ...r, permissions: sanitizePermissions(r.permissions) } : null };
}

function toRow(v: StaffValues) {
  return {
    name: v.name,
    phone: v.phone,
    email: v.email ?? null,
    roleId: v.roleId,
    designation: v.designation ?? null,
    // Department is no longer asked (roles carry it); saves leave any stored value as it is.
    joiningDate: v.joiningDate ?? null,
    employmentType: v.employmentType,
    shift: v.shift ?? null,
    reportingToId: v.reportingToId ?? null,
    skills: v.skills,
    isDriver: v.isDriver,
    emergencyContact:
      v.emergencyName || v.emergencyPhone || v.emergencyRelation
        ? { name: v.emergencyName, phone: v.emergencyPhone, relation: v.emergencyRelation }
        : null,
    status: v.status,
  };
}

async function writeBranches(tx: Tx, staffId: string, v: StaffValues) {
  await tx.delete(staffBranch).where(eq(staffBranch.staffId, staffId));
  await tx.insert(staffBranch).values([...new Set(v.branchIds)].map((branchId) => ({ staffId, branchId, isHome: branchId === v.homeBranchId })));
}

export async function createStaff(input: StaffInput): Promise<ActionResult<{ id: string; code: string; login?: LoginLink }>> {
  let ctx;
  try {
    ctx = await assertCan("staff", "create");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const actor = actorOf(ctx);
  const g = ctx.garage.id;

  if (v.giveLogin && !actor.hasStaffSettings) return { ok: false, message: "Giving login access needs the staff settings right." };
  const { errors, role: r } = await checkReferences(g, v);
  if (Object.keys(errors).length) return { ok: false, message: "Check the highlighted fields.", fieldErrors: errors };
  if (!canManageRole(actor, r!.permissions)) {
    return { ok: false, message: "That role has rights you don't have.", fieldErrors: { roleId: ["Choose a role within your own rights."] } };
  }
  const adminOnly = adminChangeRefusal(ctx.staff?.roleKey, null, r!.key);
  if (adminOnly) return { ok: false, message: adminOnly, fieldErrors: { roleId: [adminOnly] } };

  const result = await db.transaction(async (tx) => {
    if (v.status === "active" && countsTowardStaffLimit(r!.key)) {
      const head = await staffHeadcount(g, tx);
      if (atStaffLimit(head.active, head.maxStaff)) return { kind: "limit" as const, limit: head };
    }
    await alignEmployeeSequence(tx, g);
    const code = await allocateNumber(tx, { garageId: g, garageCode: ctx.garage.code, kind: "employee" });
    const [row] = await tx
      .insert(staff)
      .values({ garageId: g, employeeCode: code, ...toRow(v), salary: actor.hasStaffSettings ? (v.salary ?? null) : null })
      .returning({ id: staff.id, code: staff.employeeCode });
    await writeBranches(tx, row!.id, v);
    await logActivity(tx, ctx, { action: "create", entityType: "staff", entityId: row!.id, summary: `Added ${v.name} (${code})` });
    return { kind: "created" as const, row: row! };
  });
  if (result.kind === "limit") {
    return { ok: false, message: `Your ${result.limit.planName ?? "current"} plan allows ${result.limit.maxStaff} active staff. Upgrade the plan or deactivate someone first.` };
  }

  let login: LoginLink | undefined;
  if (v.giveLogin) {
    const issued = await issueLogin(ctx, result.row.id);
    login = issued.ok ? issued.data : { url: null, message: `${v.name} was added, but login access failed: ${issued.message}` };
  }
  return { ok: true, data: { id: result.row.id, code: result.row.code, login }, message: `${v.name} added as ${result.row.code}.` };
}

export async function updateStaff(id: string, input: StaffInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertCan("staff", "edit");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = staffSchema.safeParse({ ...input, giveLogin: false });
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const actor = actorOf(ctx);
  const g = ctx.garage.id;

  const [before] = await db
    .select({ staff, roleKey: role.key, rolePermissions: role.permissions })
    .from(staff)
    .leftJoin(role, eq(staff.roleId, role.id))
    .where(and(eq(staff.id, id), eq(staff.garageId, g), isNull(staff.deletedAt)));
  if (!before) return { ok: false, message: "This staff member no longer exists." };
  const prevRow = before.staff;
  if (!canManageRole(actor, staffPermissions(before.rolePermissions))) return { ok: false, message: "This person's role has rights you don't have, so you can't edit them." };

  const { errors, role: r } = await checkReferences(g, v, id);
  if (v.roleId !== prevRow.roleId && !actor.hasStaffSettings) errors.roleId = ["Changing a role needs the staff settings right."];
  // The new role is bounded like the current one: nobody hands out rights they don't have.
  if (v.roleId !== prevRow.roleId && r && !canManageRole(actor, r.permissions)) errors.roleId = ["Choose a role within your own rights."];
  if (v.roleId !== prevRow.roleId && id === ctx.staff?.id) errors.roleId = ["You can't change your own role. Ask another Garage Admin."];
  const deactivating = v.status === "disabled" && prevRow.status !== "disabled";
  if (deactivating && id === ctx.staff?.id) errors.status = ["You can't deactivate yourself."];
  const adminOnly = adminChangeRefusal(ctx.staff?.roleKey, before.roleKey, r?.key);
  if (adminOnly) return { ok: false, message: adminOnly };
  if (prevRow.userId && (v.email ?? null) !== prevRow.email) errors.email = ["This email is their sign-in ID and can't be changed here."];
  if (Object.keys(errors).length) return { ok: false, message: "Check the highlighted fields.", fieldErrors: errors };

  const next = { ...toRow(v), salary: actor.hasStaffSettings ? (v.salary ?? null) : prevRow.salary };
  const outcome = await db.transaction(async (tx) => {
    const members = await adminCandidates(tx, g);
    if (breaksLastAdmin(members, id, { roleKey: r!.key, status: v.status })) return LAST_ADMIN;
    // Only when this edit adds someone to the count (activated, or moved off Garage Admin).
    const wasCounted = prevRow.status === "active" && countsTowardStaffLimit(before.roleKey);
    if (v.status === "active" && countsTowardStaffLimit(r!.key) && !wasCounted) {
      const head = await staffHeadcount(g, tx);
      if (atStaffLimit(head.active, head.maxStaff)) return `Your plan allows ${head.maxStaff} active staff. Upgrade the plan or deactivate someone first.`;
    }
    await tx.update(staff).set(next).where(and(eq(staff.id, id), eq(staff.garageId, g)));
    await writeBranches(tx, id, v);
    // Deactivated from the edit form: signed out exactly as through setStaffStatus (G5).
    if (deactivating) await revokeLostGarageAccess(tx, [prevRow.userId], { reason: "staff_deactivated", actorId: ctx.user.id });
    const changed = Object.fromEntries(
      Object.entries(next).filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(prevRow[k as keyof typeof prevRow])),
    );
    // Salary is sensitive: record that it changed, never the amounts.
    const redact = (o: Record<string, unknown>) => ("salary" in o ? { ...o, salary: "changed" } : o);
    const prev = Object.fromEntries(Object.keys(changed).map((k) => [k, prevRow[k as keyof typeof prevRow]]));
    await logActivity(tx, ctx, { action: "update", entityType: "staff", entityId: id, summary: `Updated ${v.name}`, before: redact(prev), after: redact(changed) });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: { id }, message: "Staff member updated." };
}

/** Deactivate (keeps history and assignments) or activate again. */
export async function setStaffStatus(id: string, status: "active" | "disabled"): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("staff", "edit");
  } catch (err) {
    return forbidden(err);
  }
  if (status !== "active" && status !== "disabled") return { ok: false, message: "Unknown status." };
  const g = ctx.garage.id;
  const [row] = await db
    .select({ name: staff.name, code: staff.employeeCode, status: staff.status, userId: staff.userId, roleKey: role.key, rolePermissions: role.permissions })
    .from(staff)
    .leftJoin(role, eq(staff.roleId, role.id))
    .where(and(eq(staff.id, id), eq(staff.garageId, g), isNull(staff.deletedAt)));
  if (!row) return { ok: false, message: "This staff member no longer exists." };
  if (!canManageRole(actorOf(ctx), staffPermissions(row.rolePermissions))) return { ok: false, message: "This person's role has rights you don't have." };
  const adminOnly = adminChangeRefusal(ctx.staff?.roleKey, row.roleKey);
  if (adminOnly) return { ok: false, message: adminOnly };
  if (row.status === status) return { ok: true, data: undefined };
  if (status === "disabled" && id === ctx.staff.id) return { ok: false, message: "You can't deactivate yourself." };

  const outcome = await db.transaction(async (tx) => {
    if (status === "disabled") {
      if (breaksLastAdmin(await adminCandidates(tx, g), id, { status })) return LAST_ADMIN;
    } else if (countsTowardStaffLimit(row.roleKey)) {
      const head = await staffHeadcount(g, tx);
      if (atStaffLimit(head.active, head.maxStaff)) return `Your plan allows ${head.maxStaff} active staff. Upgrade the plan or deactivate someone first.`;
    }
    await tx.update(staff).set({ status }).where(and(eq(staff.id, id), eq(staff.garageId, g)));
    // Deactivated: signed out of the garage app unless they still work at another garage (G5).
    if (status === "disabled") await revokeLostGarageAccess(tx, [row.userId], { reason: "staff_deactivated", actorId: ctx.user.id });
    await logActivity(tx, ctx, {
      action: "status_change",
      entityType: "staff",
      entityId: id,
      summary: `${status === "active" ? "Activated" : "Deactivated"} ${row.name} (${row.code})`,
      before: { status: row.status },
      after: { status },
    });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: undefined, message: `${row.name} ${status === "active" ? "activated" : "deactivated"}.` };
}

/**
 * Delete a staff member. Their record is kept out of sight (soft delete) so job cards, estimates
 * and the activity log still show who did the work; they leave every list, lose sign-in to this
 * garage and stop counting toward the plan. The login is detached so the same person can be
 * added again later.
 */
export async function deleteStaff(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("staff", "delete");
  } catch (err) {
    return forbidden(err);
  }
  const g = ctx.garage.id;
  if (id === ctx.staff.id) return { ok: false, message: "You can't delete yourself." };
  const [row] = await db
    .select({ name: staff.name, code: staff.employeeCode, status: staff.status, userId: staff.userId, roleKey: role.key, rolePermissions: role.permissions })
    .from(staff)
    .leftJoin(role, eq(staff.roleId, role.id))
    .where(and(eq(staff.id, id), eq(staff.garageId, g), isNull(staff.deletedAt)));
  if (!row) return { ok: false, message: "This staff member no longer exists." };
  if (!canManageRole(actorOf(ctx), staffPermissions(row.rolePermissions))) return { ok: false, message: "This person's role has rights you don't have." };
  const adminOnly = adminChangeRefusal(ctx.staff?.roleKey, row.roleKey);
  if (adminOnly) return { ok: false, message: adminOnly };

  const outcome = await db.transaction(async (tx) => {
    if (breaksLastAdmin(await adminCandidates(tx, g), id, { archived: true })) return LAST_ADMIN;
    await tx.update(staff).set({ deletedAt: new Date(), status: "disabled", userId: null }).where(and(eq(staff.id, id), eq(staff.garageId, g)));
    await revokeLostGarageAccess(tx, [row.userId], { reason: "staff_deleted", actorId: ctx.user.id });
    await logActivity(tx, ctx, {
      action: "delete",
      entityType: "staff",
      entityId: id,
      summary: `Deleted ${row.name} (${row.code})`,
      before: { status: row.status, userId: row.userId },
      after: { deleted: true },
    });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: undefined, message: `${row.name} deleted.` };
}

/** Give Login Access / Reset Access. Returns a one-time link to send over WhatsApp, or none when they already have a password. */
export async function giveLoginAccess(staffId: string): Promise<ActionResult<LoginLink>> {
  let ctx;
  try {
    ctx = await assertCan("staff", "settings");
  } catch (err) {
    return forbidden(err);
  }
  return issueLogin(ctx, staffId);
}

async function issueLogin(ctx: GarageContext, staffId: string): Promise<ActionResult<LoginLink>> {
  const limited = await limitByUser("invite", ctx.user.id, RATE_LIMITS.inviteUser);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "invite links") };
  const g = ctx.garage.id;
  const [member] = await db
    .select({ id: staff.id, name: staff.name, email: staff.email, userId: staff.userId, status: staff.status, roleKey: role.key, roleName: role.name, rolePermissions: role.permissions })
    .from(staff)
    .leftJoin(role, eq(staff.roleId, role.id))
    .where(and(eq(staff.id, staffId), eq(staff.garageId, g), isNull(staff.deletedAt)));
  if (!member) return { ok: false, message: "This staff member no longer exists." };
  // Resetting an admin's login would hand over their account: Garage Admins only.
  const adminOnly = adminChangeRefusal(ctx.staff?.roleKey, member.roleKey);
  if (adminOnly) return { ok: false, message: adminOnly };
  // The link signs in as this person: only for someone whose rights are within the caller's own.
  if (!canManageRole(actorOf(ctx), staffPermissions(member.rolePermissions))) return { ok: false, message: "This person's role has rights you don't have." };
  if (member.status !== "active") return { ok: false, message: "Activate this staff member before giving login access." };

  const c = await auth.$context;
  let userId = member.userId;
  let hasPassword = false;
  if (userId) {
    const accounts = await c.internalAdapter.findAccounts(userId);
    hasPassword = accounts.some((a) => a.providerId === "credential" && !!a.password);
  } else {
    if (!member.email) return { ok: false, message: "Add an email first. It becomes their sign-in ID." };
    const found = await c.internalAdapter.findUserByEmail(member.email, { includeAccounts: true });
    if (found) {
      const [taken] = await db
        .select({ name: staff.name })
        .from(staff)
        .where(and(eq(staff.garageId, g), eq(staff.userId, found.user.id), ne(staff.id, staffId)));
      if (taken) return { ok: false, message: `This email already signs in as ${taken.name} in this garage.` };
      userId = found.user.id;
      hasPassword = found.accounts.some((a) => a.providerId === "credential" && !!a.password);
    } else {
      const created = await c.internalAdapter.createUser({ email: member.email, name: member.name, emailVerified: false }, { method: "admin" });
      userId = created.id;
    }
  }

  // A login used by another garage or by CarVolf belongs to its owner: link it, never reset it from here.
  const [elsewhere] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.userId, userId), ne(staff.garageId, g), isNull(staff.deletedAt)))
    .limit(1);
  const [platform] = await db.select({ id: platformAdmin.id }).from(platformAdmin).where(eq(platformAdmin.userId, userId));
  const shared = Boolean(elsewhere || platform);
  const wasLinked = Boolean(member.userId);
  if (shared && (wasLinked || !hasPassword)) {
    return { ok: false, message: "This login is also used outside this garage, so it can't be set or reset from here. Ask them to reset it from the sign-in page." };
  }

  // Existing account with a password: link only, they sign in as they already do.
  const issueToken = !(hasPassword && !wasLinked);
  const token = issueToken ? newInviteToken() : null;
  const linkedUserId = userId;

  await db.transaction(async (tx) => {
    if (!wasLinked) await tx.update(staff).set({ userId: linkedUserId }).where(and(eq(staff.id, staffId), eq(staff.garageId, g)));
    if (token) {
      await tx.delete(verification).where(eq(verification.identifier, inviteIdentifier(linkedUserId)));
      await tx.insert(verification).values({
        id: randomUUID(),
        identifier: inviteIdentifier(linkedUserId),
        value: hashInviteToken(token),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      });
    }
    await logActivity(tx, ctx, {
      action: "update",
      entityType: "staff",
      entityId: staffId,
      summary: !wasLinked ? `Gave login access to ${member.name}` : `Reset login access for ${member.name}`,
    });
  });

  if (!token) return { ok: true, data: { url: null, message: `${member.name} can sign in with their existing password.` } };
  const url = setPasswordUrl(garageAppUrl(), token, linkedUserId);
  // A first login gets the invite; a reset of an existing login gets the reset email.
  const emailed = wasLinked
    ? await emailPasswordReset({ to: member.email, name: member.name, url, requestedBy: ctx.user.name })
    : await emailInvite({ to: member.email, name: member.name, garageName: ctx.garage.name, roleName: member.roleName ?? "Staff", url });
  return { ok: true, data: { url, message: linkNote(emailed ? member.email : null) } };
}
