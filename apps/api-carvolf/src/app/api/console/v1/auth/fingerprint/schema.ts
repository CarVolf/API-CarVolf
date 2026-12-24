import { z } from "zod";

/** A P-256 public key as base64 SPKI (124 characters). core's fingerprint.ts reads and checks it. */
export const publicKey = z.string().min(1).max(256).regex(/^[A-Za-z0-9+/]+={0,2}$/);

export const keySchema = z.object({ publicKey });
