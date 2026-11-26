import "server-only";
import { readConsoleSetting } from "@/features/platform/console-settings/store";
import { contentMatchesType } from "@/lib/images";
export { shownSize } from "./schemas";

/*
 * A Super Admin's email signatures (up to 3): each a sign-off and an optional image (a scanned
 * signature or a logo). Each Super Admin has their own, kept in platform_setting under their user id.
 *
 * Email apps can't show SVG (Gmail drops it) and an SVG can carry script, so every upload,
 * SVG included, is drawn to a PNG here and only the PNG is stored.
 */

export const SIGNATURE_TYPES = ["image/png", "image/svg+xml", "image/jpeg", "image/webp"] as const;
/** Largest stored size: twice the shown size, so it stays sharp on phones. */
const MAX_W = 480;
const MAX_H = 160;

export type SignatureImage = { url: string; width: number; height: number };
export type EmailSignature = { id: string; text: string | null; image: SignatureImage | null };

/** Most signatures one Super Admin keeps. */
export const MAX_SIGNATURES = 3;

export const signatureKey = (userId: string) => `owner_email_signature:${userId}`;

function parseImage(i: unknown): SignatureImage | null {
  const x = i as { url?: unknown; width?: unknown; height?: unknown } | null | undefined;
  return x && typeof x.url === "string" && typeof x.width === "number" && typeof x.height === "number" && x.width > 0 && x.height > 0
    ? { url: x.url, width: x.width, height: x.height }
    : null;
}

function parseOne(v: unknown, fallbackId: string): EmailSignature | null {
  const x = (v ?? {}) as { id?: unknown; text?: unknown; image?: unknown };
  const text = typeof x.text === "string" && x.text.trim() ? x.text.slice(0, 300) : null;
  const image = parseImage(x.image);
  if (!text && !image) return null;
  return { id: typeof x.id === "string" && /^[a-z0-9-]{1,64}$/i.test(x.id) ? x.id : fallbackId, text, image };
}

/**
 * The saved signatures, oldest first. Reads the list ({ items: [...] }) and the single signature
 * saved before there could be several ({ text, image }), which becomes the first.
 */
export function parseSignatures(v: unknown): EmailSignature[] {
  const x = (v ?? {}) as { items?: unknown };
  const list = Array.isArray(x.items) ? x.items : [v];
  return list
    .map((item, i) => parseOne(item, `sig-${i + 1}`))
    .filter((s): s is EmailSignature => s !== null)
    .slice(0, MAX_SIGNATURES);
}

export async function readSignatures(userId: string): Promise<EmailSignature[]> {
  return parseSignatures(await readConsoleSetting(signatureKey(userId)));
}

export class SignatureImageError extends Error {}

/**
 * Checks the upload really is the image it says (SVG: no script, handlers or outside links),
 * then draws it to a PNG no bigger than 480 × 160, transparent background kept.
 */
export async function signaturePng(bytes: Buffer, type: string): Promise<{ png: Buffer; width: number; height: number }> {
  if (!(SIGNATURE_TYPES as readonly string[]).includes(type)) throw new SignatureImageError("Use a PNG or SVG image (JPG and WebP work too).");
  if (!contentMatchesType(bytes, type)) throw new SignatureImageError("That file isn't a valid image of its type. Export it again as PNG or SVG.");
  try {
    // Loaded only when an image is uploaded: sharp is a large native module, and importing it at
    // the top would load it with every page that reads signatures.
    const { default: sharp } = await import("sharp");
    // SVGs are drawn at a high density so small artboards stay sharp once scaled.
    const img = sharp(bytes, type === "image/svg+xml" ? { density: 300 } : {}).rotate();
    const { data, info } = await img
      .resize(MAX_W, MAX_H, { fit: "inside", withoutEnlargement: type !== "image/svg+xml" })
      .png({ compressionLevel: 9 })
      .toBuffer({ resolveWithObject: true });
    return { png: data, width: info.width, height: info.height };
  } catch {
    throw new SignatureImageError("That image couldn't be read. Export it again as PNG or SVG.");
  }
}
