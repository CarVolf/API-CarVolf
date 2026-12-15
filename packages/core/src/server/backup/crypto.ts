import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "../../env";

/*
 * Encryption for garage backups and Google Drive tokens: AES-256-GCM under BACKUP_ENCRYPTION_KEY.
 * Each backup gets its own random data key, wrapped by the master key; the key id (first 8 bytes of
 * the key's SHA-256, hex) says which master key wrapped it, so BACKUP_ENCRYPTION_KEY can be rotated
 * with the old one kept as BACKUP_ENCRYPTION_KEY_PREVIOUS until no backup needs it.
 */

export class BackupKeyError extends Error {
  constructor(message = "Backups aren't set up on this server yet. Ask CarVolf support to switch them on.") {
    super(message);
    this.name = "BackupKeyError";
  }
}

type MasterKey = { id: string; key: Buffer };

function keyFrom(b64: string | undefined): MasterKey | null {
  if (!b64) return null;
  const key = Buffer.from(b64, "base64");
  if (key.length !== 32) return null;
  return { id: createHash("sha256").update(key).digest("hex").slice(0, 16), key };
}

function currentKey(): MasterKey {
  const k = keyFrom(env.BACKUP_ENCRYPTION_KEY);
  if (!k) throw new BackupKeyError();
  return k;
}

function keyById(id: string): MasterKey {
  for (const k of [keyFrom(env.BACKUP_ENCRYPTION_KEY), keyFrom(env.BACKUP_ENCRYPTION_KEY_PREVIOUS)]) {
    if (k && k.id === id) return k;
  }
  throw new BackupKeyError("This backup was encrypted with a key this server no longer has. Ask CarVolf support.");
}

export type Sealed = { iv: string; tag: string; data: string };

function seal(key: Buffer, plain: Buffer, aad?: Buffer): { iv: Buffer; tag: Buffer; data: Buffer } {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  if (aad) c.setAAD(aad);
  const data = Buffer.concat([c.update(plain), c.final()]);
  return { iv, tag: c.getAuthTag(), data };
}

function open(key: Buffer, iv: Buffer, tag: Buffer, data: Buffer, aad?: Buffer): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, iv);
  if (aad) d.setAAD(aad);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}

/** Envelope for one backup: a fresh data key, wrapped by the current master key. */
export type Envelope = { keyId: string; wrapped: Sealed };

export function newDataKey(): { dataKey: Buffer; envelope: Envelope } {
  const master = currentKey();
  const dataKey = randomBytes(32);
  const w = seal(master.key, dataKey);
  return {
    dataKey,
    envelope: { keyId: master.id, wrapped: { iv: w.iv.toString("base64"), tag: w.tag.toString("base64"), data: w.data.toString("base64") } },
  };
}

export function unwrapDataKey(envelope: Envelope): Buffer {
  const master = keyById(envelope.keyId);
  const w = envelope.wrapped;
  return open(master.key, Buffer.from(w.iv, "base64"), Buffer.from(w.tag, "base64"), Buffer.from(w.data, "base64"));
}

/** Encrypt bytes under a data key; `aad` binds them to the manifest so neither can be swapped. */
export function encryptWith(dataKey: Buffer, plain: Buffer, aad: Buffer): { iv: Buffer; tag: Buffer; data: Buffer } {
  return seal(dataKey, plain, aad);
}

export function decryptWith(dataKey: Buffer, iv: Buffer, tag: Buffer, data: Buffer, aad: Buffer): Buffer {
  return open(dataKey, iv, tag, data, aad);
}

/** A short secret (a Google refresh token) for a database column: "v1.<keyId>.<iv>.<tag>.<data>". */
export function encryptSecret(plain: string): string {
  const master = currentKey();
  const s = seal(master.key, Buffer.from(plain, "utf8"));
  return ["v1", master.id, s.iv.toString("base64"), s.tag.toString("base64"), s.data.toString("base64")].join(".");
}

export function decryptSecret(sealed: string): string {
  const [v, keyId, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !keyId || !iv || !tag || !data) throw new BackupKeyError("The stored Google Drive link is unreadable. Connect Google Drive again.");
  const master = keyById(keyId);
  return open(master.key, Buffer.from(iv, "base64"), Buffer.from(tag, "base64"), Buffer.from(data, "base64")).toString("utf8");
}
