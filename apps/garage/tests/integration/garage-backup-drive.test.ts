import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@bms-carvolf/database/schema";

const url = process.env.TEST_DATABASE_URL;
const uploads = mkdtempSync(path.join(tmpdir(), "cv-backup-uploads-"));
process.env.LOCAL_UPLOAD_DIR = uploads;
process.env.BACKUP_ENCRYPTION_KEY ??= randomBytes(32).toString("base64");
process.env.GOOGLE_OAUTH_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_OAUTH_CLIENT_SECRET = "test-secret";

const { encryptSecret } = await import("@bms-carvolf/core/server/backup/crypto");
const { makeState, readState } = await import("@bms-carvolf/core/server/backup/google-drive");
const { dueGarages, pruneBackups, runBackup, KEEP_ON_SERVER } = await import("@bms-carvolf/core/server/backup/service");
const { restoreMissingPhotos } = await import("@bms-carvolf/core/server/backup/photos");
const { openBackupFor } = await import("@bms-carvolf/core/server/backup/restore");
const { downloadFile } = await import("@bms-carvolf/core/server/backup/google-drive");

/** An in-memory Google: OAuth token endpoint and the few Drive calls the app makes. */
function fakeGoogle() {
  const files = new Map<string, { name: string; parents: string[]; bytes: Buffer; folder: boolean; appProperties?: Record<string, string>; createdTime: string }>();
  const uploads = new Map<string, { name: string; parents: string[]; appProperties?: Record<string, string> }>();
  let n = 0;
  const state = { revoked: false, calls: [] as string[] };
  const id = () => `file${String(++n).padStart(8, "0")}`;
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init.method ?? "GET").toUpperCase();
    state.calls.push(`${method} ${u.pathname}`);
    if (u.href.startsWith("https://oauth2.googleapis.com/token")) {
      return state.revoked ? json({ error: "invalid_grant" }, 400) : json({ access_token: "ya29.test" });
    }
    if (u.href.startsWith("https://oauth2.googleapis.com/revoke")) return json({});
    if (u.pathname === "/upload/drive/v3/files" && method === "POST") {
      const meta = JSON.parse(String(init.body)) as { name: string; parents: string[]; appProperties?: Record<string, string> };
      const uploadId = id();
      uploads.set(uploadId, meta);
      return new Response(null, { status: 200, headers: { location: `https://www.googleapis.com/upload/drive/v3/files?upload_id=${uploadId}` } });
    }
    if (u.pathname === "/upload/drive/v3/files" && method === "PUT") {
      const meta = uploads.get(u.searchParams.get("upload_id")!)!;
      const fid = id();
      const bytes = Buffer.from(init.body as Uint8Array);
      files.set(fid, { ...meta, bytes, folder: false, createdTime: new Date().toISOString() });
      return json({ id: fid, name: meta.name, size: String(bytes.length), appProperties: meta.appProperties });
    }
    if (u.pathname === "/drive/v3/files" && method === "POST") {
      const meta = JSON.parse(String(init.body)) as { name: string; parents?: string[] };
      const fid = id();
      files.set(fid, { name: meta.name, parents: meta.parents ?? [], bytes: Buffer.alloc(0), folder: true, createdTime: new Date().toISOString() });
      return json({ id: fid });
    }
    if (u.pathname === "/drive/v3/files" && method === "GET") {
      const parent = /'([^']+)' in parents/.exec(u.searchParams.get("q") ?? "")?.[1];
      const list = [...files.entries()].filter(([, f]) => !f.folder && f.parents.includes(parent!)).map(([fid, f]) => ({ id: fid, name: f.name, size: String(f.bytes.length), appProperties: f.appProperties }));
      return json({ files: list });
    }
    const m = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
    if (m && method === "GET") {
      const f = files.get(decodeURIComponent(m[1]!));
      if (!f) return json({ error: { errors: [{ reason: "notFound" }] } }, 404);
      if (u.searchParams.get("alt") === "media") return new Response(new Uint8Array(f.bytes));
      return json({ id: m[1], name: f.name, parents: f.parents, trashed: false });
    }
    return json({ error: "unexpected call" }, 500);
  };
  return { files, state, fetchImpl };
}

describe.skipIf(!url)("garage backups to Google Drive (integration)", () => {
  const pool = new Pool({ connectionString: url, max: 3 });
  const db = drizzle(pool, { schema, casing: "snake_case" });
  const stamp = Date.now().toString().slice(-8);
  const google = fakeGoogle();
  let garageId = "";
  const logo = `/uploads/garages/test-${stamp}/logo/logo.png`;
  const cover = `/uploads/garages/test-${stamp}/cover/cover.png`;
  const pngBytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(64)]);

  beforeAll(async () => {
    vi.stubGlobal("fetch", google.fetchImpl);
    for (const f of [logo, cover]) {
      const p = path.join(uploads, f.slice("/uploads/".length));
      mkdirSync(path.dirname(p), { recursive: true });
      writeFileSync(p, pngBytes);
    }
    const [g] = await db.insert(schema.garage).values({ code: `GDR${stamp}`, name: "Drive Test Motors", status: "active", logoKey: logo, coverKey: cover }).returning();
    garageId = g!.id;
    await db.insert(schema.customer).values({ garageId, code: "CU-0001", name: "Ravi Sharma", phone: "+919829012345" });
    await db.insert(schema.garageBackupConnection).values({ garageId, accountEmail: "owner@example.test", refreshTokenEnc: encryptSecret("1//refresh-test") });
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (garageId) {
      await db.execute(sql`delete from customer where garage_id = ${garageId}`);
      await db.delete(schema.garage).where(eq(schema.garage.id, garageId));
    }
    await pool.end();
    rmSync(uploads, { recursive: true, force: true });
  });

  it("saves the backup and the photos to Drive, encrypted, and only new photos next time", async () => {
    const r = await runBackup({ garageId, kind: "manual", userId: null, deadline: Date.now() + 60_000 });
    expect(r).toMatchObject({ drive: "saved", photos: { copied: 2, missing: 0, failed: 0, remaining: 0 } });
    const [row] = await db.select().from(schema.garageBackup).where(eq(schema.garageBackup.id, r.backupId!));
    expect(row!.driveFileId).toBeTruthy();
    // The Drive copy is the same encrypted file, and restores like the server copy.
    const driveCopy = await downloadFile("ya29.test", row!.driveFileId!);
    expect(driveCopy.equals(row!.data!)).toBe(true);
    expect(openBackupFor(garageId, driveCopy).manifest.tables.customer!.rows).toBe(1);
    // Photos in Drive are encrypted, never the raw image.
    const photos = [...google.files.values()].filter((f) => f.name.endsWith(".cvimg"));
    expect(photos).toHaveLength(2);
    expect(photos.every((p) => !p.bytes.includes(pngBytes.subarray(8)))).toBe(true);

    const again = await runBackup({ garageId, kind: "manual", userId: null, deadline: Date.now() + 60_000 });
    expect(again.photos).toMatchObject({ copied: 0 });
  });

  it("puts a missing photo back from Drive", async () => {
    const file = path.join(uploads, logo.slice("/uploads/".length));
    rmSync(file);
    const r = await restoreMissingPhotos({ garageId, token: "ya29.test", deadline: Date.now() + 60_000 });
    expect(r).toMatchObject({ restored: 1, notInDrive: 0, failed: 0 });
    expect(readFileSync(file).equals(pngBytes)).toBe(true);
  });

  it("keeps the backup on CarVolf and says so when Google access was removed", async () => {
    google.state.revoked = true;
    const r = await runBackup({ garageId, kind: "manual", userId: null, deadline: Date.now() + 60_000 });
    google.state.revoked = false;
    expect(r.backupId).toBeTruthy();
    expect(r).toMatchObject({ drive: "failed" });
    expect(r.driveError).toMatch(/Connect Google Drive again/);
    const [conn] = await db.select().from(schema.garageBackupConnection).where(eq(schema.garageBackupConnection.garageId, garageId));
    expect(conn!.lastError).toMatch(/Connect Google Drive again/);
  });

  it("keeps a few files on the server; older ones stay as Drive pointers or go", async () => {
    await pruneBackups(garageId);
    const rows = await db
      .select({ data: sql<boolean>`${schema.garageBackup.data} is not null`, drive: schema.garageBackup.driveFileId })
      .from(schema.garageBackup)
      .where(and(eq(schema.garageBackup.garageId, garageId), eq(schema.garageBackup.status, "ready")));
    expect(rows.filter((r) => r.data)).toHaveLength(KEEP_ON_SERVER);
    // Everything without a server copy is still in Drive.
    expect(rows.filter((r) => !r.data).every((r) => r.drive)).toBe(true);
  });

  it("picks only garages whose schedule says a backup is due", async () => {
    await db.insert(schema.garageSetting).values({ garageId, key: "backup", value: { frequency: "daily" } });
    expect(await dueGarages()).not.toContain(garageId); // backed up minutes ago
    const tomorrow = new Date(Date.now() + 21 * 3600_000);
    expect(await dueGarages(tomorrow)).toContain(garageId);
    await db.update(schema.garageSetting).set({ value: { frequency: "weekly" } }).where(and(eq(schema.garageSetting.garageId, garageId), eq(schema.garageSetting.key, "backup")));
    expect(await dueGarages(tomorrow)).not.toContain(garageId);
    expect(await dueGarages(new Date(Date.now() + 7 * 864e5))).toContain(garageId);
    await db.update(schema.garageSetting).set({ value: { frequency: "manual" } }).where(and(eq(schema.garageSetting.garageId, garageId), eq(schema.garageSetting.key, "backup")));
    expect(await dueGarages(new Date(Date.now() + 30 * 864e5))).not.toContain(garageId);
  });

  it("accepts only its own unexpired, untampered OAuth state", () => {
    const state = makeState(garageId, "user-1");
    expect(readState(state)).toEqual({ garageId, userId: "user-1" });
    expect(readState(state, Date.now() + 11 * 60_000)).toBeNull();
    const [payload, mac] = state.split(".");
    const forged = Buffer.from(JSON.stringify({ g: "another-garage", u: "user-1", e: Date.now() + 60_000, n: "x" })).toString("base64url");
    expect(readState(`${forged}.${mac}`)).toBeNull();
    expect(readState(`${payload}.${mac}x`)).toBeNull();
  });
});
