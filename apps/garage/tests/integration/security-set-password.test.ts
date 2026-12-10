import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray, like } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";
import { hashInviteToken, inviteIdentifier, newInviteToken } from "@bms-carvolf/core/features/staff/invite-token";

/*
 * The public set-password link (G8, docs/security/rbac-permission-matrix.md): the one-time token is
 * the credential. Runs the real action against the database; only Next's request plumbing is faked.
 */
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => undefined }));

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("set-password link (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const uid = `sp-${stamp}`;
  const other = `sp-limit-${stamp}`;
  let garageId = "";
  let staffId = "";
  let setPasswordFromInvite: (typeof import("@bms-carvolf/core/features/staff/set-password-action"))["setPasswordFromInvite"];

  async function invite(who: string, expiresInMs = 3_600_000) {
    const token = newInviteToken();
    await db.delete(schema.verification).where(eq(schema.verification.identifier, inviteIdentifier(who)));
    await db.insert(schema.verification).values({ id: `v-${who}-${Math.random()}`, identifier: inviteIdentifier(who), value: hashInviteToken(token), expiresAt: new Date(Date.now() + expiresInMs) });
    return token;
  }
  const submit = (who: string, token: string, password = "Garage-pass-2026") => setPasswordFromInvite({ uid: who, token, password, confirm: password });

  beforeAll(async () => {
    ({ setPasswordFromInvite } = await import("@bms-carvolf/core/features/staff/set-password-action"));
    await db.insert(schema.user).values([
      { id: uid, name: "Sunita Rao", email: `${uid}@example.test` },
      { id: other, name: "Limit Test", email: `${other}@example.test` },
    ]);
    const [g] = await db.insert(schema.garage).values({ code: `SP${stamp}`, name: "Set Password Garage", status: "active" }).returning();
    garageId = g!.id;
    const [r] = await db.insert(schema.role).values({ garageId, key: "technician", name: "Technician", permissions: {} }).returning();
    const [s] = await db.insert(schema.staff).values({ garageId, userId: uid, roleId: r!.id, name: "Sunita Rao", phone: "+919811100031", employeeCode: "EMP-0001", status: "active" }).returning();
    staffId = s!.id;
    // Sessions in both apps from before: a new password ends them all.
    await db.insert(schema.session).values([
      { id: `sp-g-${stamp}`, token: `sp-g-${stamp}`, userId: uid, app: "garage", expiresAt: new Date(Date.now() + 3_600_000) },
      { id: `sp-c-${stamp}`, token: `sp-c-${stamp}`, userId: uid, app: "console", expiresAt: new Date(Date.now() + 3_600_000) },
    ]);
  });

  afterAll(async () => {
    await db.delete(schema.securityEvent).where(inArray(schema.securityEvent.userId, [uid, other]));
    await db.delete(schema.verification).where(inArray(schema.verification.identifier, [inviteIdentifier(uid), inviteIdentifier(other)]));
    await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, `%${stamp}%`));
    await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, "app:set-password:ip:%"));
    await db.delete(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
    await db.delete(schema.staff).where(eq(schema.staff.garageId, garageId));
    await db.delete(schema.role).where(eq(schema.role.garageId, garageId));
    await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    await db.delete(schema.user).where(inArray(schema.user.id, [uid, other]));
    await pool.end();
  });

  it("refuses a wrong or expired token and leaves the link usable", async () => {
    const token = await invite(uid);
    expect(await submit(uid, `${token.slice(0, -4)}AAAA`)).toMatchObject({ ok: false, message: expect.stringMatching(/expired or was already used/) });
    expect(await db.select().from(schema.verification).where(eq(schema.verification.identifier, inviteIdentifier(uid)))).toHaveLength(1);

    const stale = await invite(uid, -1000);
    expect(await submit(uid, stale)).toMatchObject({ ok: false });
    expect(await db.select().from(schema.account).where(eq(schema.account.userId, uid))).toHaveLength(0);
  });

  it("sets the password, uses up the link, ends every session and records it, all at once", async () => {
    const token = await invite(uid);
    await expect(submit(uid, token)).rejects.toThrow(/NEXT_REDIRECT/); // on to /login

    const [cred] = await db.select().from(schema.account).where(and(eq(schema.account.userId, uid), eq(schema.account.providerId, "credential")));
    const { auth } = await import("@bms-carvolf/core/server/auth/auth");
    expect(await (await auth.$context).password.verify({ hash: cred!.password!, password: "Garage-pass-2026" })).toBe(true);
    expect(await db.select().from(schema.verification).where(eq(schema.verification.identifier, inviteIdentifier(uid)))).toHaveLength(0);
    expect(await db.select().from(schema.session).where(eq(schema.session.userId, uid))).toHaveLength(0);
    const [event] = await db.select().from(schema.securityEvent).where(and(eq(schema.securityEvent.userId, uid), eq(schema.securityEvent.event, "password_changed")));
    expect(event?.detail).toEqual({ via: "invite_link", sessionsEnded: 2 });
    expect(JSON.stringify(event)).not.toContain(token);
    const logs = await db.select({ entityId: schema.activityLog.entityId }).from(schema.activityLog).where(eq(schema.activityLog.garageId, garageId));
    expect(logs.map((l) => l.entityId)).toContain(staffId);

    // The same link a second time does nothing.
    expect(await submit(uid, token, "Another-pass-2026")).toMatchObject({ ok: false });
    const [still] = await db.select().from(schema.account).where(eq(schema.account.id, cred!.id));
    expect(await (await auth.$context).password.verify({ hash: still!.password!, password: "Garage-pass-2026" })).toBe(true);
  });

  it("lets only one of two simultaneous submissions use the link", async () => {
    const token = await invite(uid);
    const results = await Promise.allSettled([submit(uid, token, "First-pass-2026"), submit(uid, token, "Second-pass-2026")]);
    const won = results.filter((r) => r.status === "rejected" && /NEXT_REDIRECT/.test(String((r as PromiseRejectedResult).reason)));
    const lost = results.filter((r) => r.status === "fulfilled" && !(r.value as { ok: boolean }).ok);
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
  });

  it("stops guessing after 5 tries per invited person", async () => {
    // Tests all come from 127.0.0.1: clear the per-IP counter so this checks the per-person limit.
    await db.delete(schema.rateLimit).where(like(schema.rateLimit.key, "app:set-password:ip:%"));
    await invite(other);
    const tries = [];
    for (let i = 0; i < 6; i++) tries.push(await submit(other, `wrong-token-${i}-xxxxxxxxxxxxxxxx`));
    expect(tries.slice(0, 5).every((t) => !t.ok && /expired or was already used/.test(t.message))).toBe(true);
    expect(tries[5]).toMatchObject({ ok: false, message: expect.stringMatching(/Too many/) });
  });
});
