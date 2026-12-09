import "server-only";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { garage, garageBackupFile, workOrderInspectionPoint } from "@bms-carvolf/database/schema";
import { db } from "@/server/db";
import { readStoredFile, restoreStoredFile, storedFileExists, StorageNotConfiguredError, type StoredFile } from "@/server/storage";
import { decryptWith, encryptWith, newDataKey, unwrapDataKey, type Envelope } from "./crypto";
import { downloadFile, uploadFile } from "./google-drive";

/*
 * Photo files in a garage's Drive backup folder (docs/architecture/garage-backup-and-caching.md →
 * Photos). Each photo is encrypted like a backup ("CVIMG\n", header length, header, data; the header
 * is the AES-GCM additional data) and recorded in garage_backup_file by the SHA-256 of its URL, so
 * each run copies only photos Drive doesn't have yet. Runs stop at the deadline and carry on next time.
 */

const MAGIC = Buffer.from("CVIMG\n", "utf8");

type Header = { format: 1; url: string; contentType: string; encryption: Envelope };

export const urlHash = (url: string) => createHash("sha256").update(url).digest("hex");

/** Every photo URL the garage's records point at. Logo and cover are on the garage row (kept, not restored). */
export async function garagePhotoUrls(garageId: string): Promise<string[]> {
  const [points, [g]] = await Promise.all([
    db
      .selectDistinct({ url: workOrderInspectionPoint.photoUrl })
      .from(workOrderInspectionPoint)
      .where(and(eq(workOrderInspectionPoint.garageId, garageId), sql`${workOrderInspectionPoint.photoUrl} is not null`)),
    db.select({ logo: garage.logoKey, cover: garage.coverKey }).from(garage).where(eq(garage.id, garageId)),
  ]);
  const urls = new Set<string>();
  for (const p of points) if (p.url) urls.add(p.url);
  if (g?.logo) urls.add(g.logo);
  if (g?.cover) urls.add(g.cover);
  return [...urls];
}

export function sealPhoto(url: string, file: StoredFile): Buffer {
  const { dataKey, envelope } = newDataKey();
  const header: Header = { format: 1, url, contentType: file.contentType, encryption: envelope };
  const headerBytes = Buffer.from(JSON.stringify(header), "utf8");
  const sealed = encryptWith(dataKey, file.bytes, headerBytes);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(headerBytes.length);
  return Buffer.concat([MAGIC, len, headerBytes, sealed.iv, sealed.tag, sealed.data]);
}

export function openPhoto(sealedFile: Buffer): { url: string; file: StoredFile } {
  if (!sealedFile.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Not a CarVolf photo backup.");
  const len = sealedFile.readUInt32BE(MAGIC.length);
  const start = MAGIC.length + 4;
  const headerBytes = sealedFile.subarray(start, start + len);
  const header = JSON.parse(headerBytes.toString("utf8")) as Header;
  const rest = sealedFile.subarray(start + len);
  const bytes = decryptWith(unwrapDataKey(header.encryption), rest.subarray(0, 12), rest.subarray(12, 28), rest.subarray(28), headerBytes);
  return { url: header.url, file: { bytes, contentType: header.contentType } };
}

export type PhotoSyncResult = { copied: number; missing: number; failed: number; remaining: number };

/** Copies photos Drive doesn't have yet, until the deadline. */
export async function syncPhotos(opts: { garageId: string; token: string; photosFolderId: string; deadline: number }): Promise<PhotoSyncResult> {
  const urls = await garagePhotoUrls(opts.garageId);
  const done = new Set(
    (await db.select({ h: garageBackupFile.urlHash }).from(garageBackupFile).where(eq(garageBackupFile.garageId, opts.garageId))).map((r) => r.h),
  );
  const todo = urls.filter((u) => !done.has(urlHash(u)));
  const result: PhotoSyncResult = { copied: 0, missing: 0, failed: 0, remaining: 0 };
  for (const [i, url] of todo.entries()) {
    if (Date.now() > opts.deadline) {
      result.remaining = todo.length - i;
      break;
    }
    try {
      const file = await readStoredFile(url);
      if (!file) {
        result.missing += 1;
        continue;
      }
      const sealed = sealPhoto(url, file);
      const name = `${urlHash(url).slice(0, 16)}-${url.split("/").pop()?.replace(/[^A-Za-z0-9._-]/g, "") ?? "photo"}.cvimg`;
      const uploaded = await uploadFile(opts.token, { name, parent: opts.photosFolderId, bytes: sealed, mimeType: "application/octet-stream", appProperties: { carvolf: "photo" } });
      await db
        .insert(garageBackupFile)
        .values({ garageId: opts.garageId, urlHash: urlHash(url), url, driveFileId: uploaded.id, sizeBytes: sealed.length })
        .onConflictDoNothing();
      result.copied += 1;
    } catch (err) {
      // Drive refusing (revoked, full) stops the run; one unreadable photo doesn't.
      if (err instanceof Error && err.name === "DriveError") throw err;
      result.failed += 1;
    }
  }
  return result;
}

export type PhotoRestoreResult = { restored: number; notInDrive: number; failed: number; remaining: number; storageOff: boolean };

/**
 * Puts back photos whose files are gone, from the Drive copies. A photo restored to a new address
 * (it was in another Blob store) has its records repointed, inside this garage only.
 */
export async function restoreMissingPhotos(opts: { garageId: string; token: string; deadline: number }): Promise<PhotoRestoreResult> {
  const urls = await garagePhotoUrls(opts.garageId);
  const copies = new Map(
    (await db.select({ h: garageBackupFile.urlHash, id: garageBackupFile.driveFileId }).from(garageBackupFile).where(eq(garageBackupFile.garageId, opts.garageId))).map((r) => [r.h, r.id]),
  );
  const result: PhotoRestoreResult = { restored: 0, notInDrive: 0, failed: 0, remaining: 0, storageOff: false };
  for (const [i, url] of urls.entries()) {
    if (Date.now() > opts.deadline) {
      result.remaining = urls.length - i;
      break;
    }
    try {
      if (await storedFileExists(url)) continue;
      const driveId = copies.get(urlHash(url));
      if (!driveId) {
        result.notInDrive += 1;
        continue;
      }
      const { url: original, file } = openPhoto(await downloadFile(opts.token, driveId));
      if (original !== url) throw new Error("Photo backup doesn't match its record.");
      const now = await restoreStoredFile(url, file);
      if (now !== url) {
        await db.transaction(async (tx) => {
          await tx.update(workOrderInspectionPoint).set({ photoUrl: now }).where(and(eq(workOrderInspectionPoint.garageId, opts.garageId), eq(workOrderInspectionPoint.photoUrl, url)));
          await tx.update(garage).set({ logoKey: now }).where(and(eq(garage.id, opts.garageId), eq(garage.logoKey, url)));
          await tx.update(garage).set({ coverKey: now }).where(and(eq(garage.id, opts.garageId), eq(garage.coverKey, url)));
          await tx
            .insert(garageBackupFile)
            .values({ garageId: opts.garageId, urlHash: urlHash(now), url: now, driveFileId: driveId, sizeBytes: 0 })
            .onConflictDoNothing();
        });
      }
      result.restored += 1;
    } catch (err) {
      if (err instanceof StorageNotConfiguredError) {
        result.storageOff = true;
        break;
      }
      if (err instanceof Error && err.name === "DriveError") throw err;
      result.failed += 1;
    }
  }
  return result;
}
