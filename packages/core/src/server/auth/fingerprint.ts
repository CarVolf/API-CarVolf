import "server-only";
import { createHash, createPublicKey, randomBytes, verify, type KeyObject } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { verification } from "@bms-carvolf/database/schema";
import { db } from "../db";

/*
 * Fingerprint sign-in for the CarVolf Console app (docs/architecture/console-mobile-api.md, section 3).
 *
 * The phone makes a P-256 key pair in its secure hardware. The private half never leaves it and signs
 * only right after the person's fingerprint. An admin who is fully signed in enrols the public half;
 * later the phone signs a one-time challenge with it to get a new session, with no password or code.
 *
 * Each key is a verification row: identifier "trust-device-fp-<SHA-256 of the key>", value = the user
 * id, 30 days, renewed at each sign-in. The "trust-device-" prefix is deliberate: forgetTrustedDevices
 * (revoke.ts, and BMS-CarVolf's own copy) deletes by it, so a password change, a two-step reset or
 * disabling the admin ends fingerprint sign-in as well. The two kinds can't stand in for each other:
 * the two-factor plugin accepts only values it signed itself, and this file accepts only a signature
 * by the key whose hash is in the identifier.
 */
export const FINGERPRINT_KEY_DAYS = 30;
const KEY_PREFIX = "trust-device-fp-";
const CHALLENGE_PREFIX = "fingerprint-challenge-";
const CHALLENGE_SECONDS = 2 * 60;

/** What the phone signs: the purpose, so the signature is no use anywhere else, then the challenge. */
export const FINGERPRINT_MESSAGE_PREFIX = "carvolf-console-fingerprint-v1:";

const keyExpiry = () => new Date(Date.now() + FINGERPRINT_KEY_DAYS * 24 * 60 * 60 * 1000);

/** The key from the app (base64 SPKI), or null unless it is a P-256 public key. */
function readKey(publicKey: string): { key: KeyObject; id: string } | null {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });
    if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") return null;
    // Hashed from the parsed key, so one key has one id however it was encoded.
    const id = createHash("sha256").update(key.export({ format: "der", type: "spki" })).digest("hex");
    return { key, id };
  } catch {
    return null;
  }
}

/** The user an enrolled, unexpired key belongs to. */
async function ownerOf(id: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: verification.value })
    .from(verification)
    .where(and(eq(verification.identifier, KEY_PREFIX + id), gt(verification.expiresAt, new Date())))
    .limit(1);
  return row?.userId ?? null;
}

/** Enrols this phone's key for [userId]. Null when it isn't a usable key, or is someone else's. */
export async function enrolFingerprintKey(userId: string, publicKey: string): Promise<{ trustedUntil: Date } | null> {
  const parsed = readKey(publicKey);
  if (!parsed) return null;
  const owner = await ownerOf(parsed.id);
  if (owner && owner !== userId) return null;
  const identifier = KEY_PREFIX + parsed.id;
  const expiresAt = keyExpiry();
  await db.transaction(async (tx) => {
    await tx.delete(verification).where(eq(verification.identifier, identifier));
    await tx.insert(verification).values({ id: randomBytes(16).toString("hex"), identifier, value: userId, expiresAt });
  });
  return { trustedUntil: expiresAt };
}

/** Forgets this phone's key, if it is [userId]'s. */
export async function forgetFingerprintKey(userId: string, publicKey: string): Promise<void> {
  const parsed = readKey(publicKey);
  if (!parsed) return;
  await db.delete(verification).where(and(eq(verification.identifier, KEY_PREFIX + parsed.id), eq(verification.value, userId)));
}

/** A one-time challenge for an enrolled key; null for any other, so strangers can't fill the table. */
export async function startFingerprintChallenge(publicKey: string): Promise<{ challenge: string; expiresAt: Date } | null> {
  const parsed = readKey(publicKey);
  if (!parsed || !(await ownerOf(parsed.id))) return null;
  const challenge = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + CHALLENGE_SECONDS * 1000);
  await db.insert(verification).values({ id: randomBytes(16).toString("hex"), identifier: CHALLENGE_PREFIX + challenge, value: parsed.id, expiresAt });
  return { challenge, expiresAt };
}

export type FingerprintProof = { publicKey: string; challenge: string; signature: string };

/**
 * Who a signed challenge proves is signing in, or null. The challenge is used up whatever the
 * outcome: deleting it is the check, so two requests can't both spend it. [failedUserId] names the
 * account when its key was right but the proof wasn't, for the audit trail.
 */
export async function checkFingerprintProof(proof: FingerprintProof): Promise<{ userId: string } | { userId: null; failedUserId: string | null }> {
  const parsed = readKey(proof.publicKey);
  if (!parsed) return { userId: null, failedUserId: null };
  const [spent] = await db
    .delete(verification)
    .where(and(eq(verification.identifier, CHALLENGE_PREFIX + proof.challenge), eq(verification.value, parsed.id)))
    .returning({ expiresAt: verification.expiresAt });
  const owner = await ownerOf(parsed.id);
  if (!owner || !spent || spent.expiresAt <= new Date()) return { userId: null, failedUserId: owner };
  const signed = verify("sha256", Buffer.from(FINGERPRINT_MESSAGE_PREFIX + proof.challenge, "utf8"), parsed.key, Buffer.from(proof.signature, "base64"));
  return signed ? { userId: owner } : { userId: null, failedUserId: owner };
}

/** Thirty more days after a sign-in. Only an existing row: one forgotten meanwhile stays forgotten. */
export async function renewFingerprintKey(userId: string, publicKey: string): Promise<Date> {
  const parsed = readKey(publicKey);
  const expiresAt = keyExpiry();
  if (parsed) await db.update(verification).set({ expiresAt }).where(and(eq(verification.identifier, KEY_PREFIX + parsed.id), eq(verification.value, userId)));
  return expiresAt;
}
