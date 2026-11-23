/*
 * Rules for uploaded images (brand logos, garage icons, covers). Pure, shared by the upload
 * controls and the server actions; the server always re-checks.
 */

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** SVG is allowed only for CarVolf's own brand logos, uploaded by a Super Admin. */
export const BRAND_IMAGE_TYPES = [...IMAGE_TYPES, "image/svg+xml"] as const;

export const ICON_MAX_BYTES = 1024 * 1024; // 1 MB
export const COVER_MAX_BYTES = 3 * 1024 * 1024; // 3 MB

/** Null when the file is fine, otherwise a message for the person. */
export function imageProblem(file: { type: string; size: number } | null | undefined, opts: { maxBytes: number; types: readonly string[] }): string | null {
  if (!file || file.size === 0) return "Choose an image to upload.";
  if (!opts.types.includes(file.type)) return opts.types.includes("image/svg+xml") ? "Use a PNG, JPG, WebP or SVG image." : "Use a PNG, JPG or WebP image.";
  if (file.size > opts.maxBytes) return `Keep the image under ${Math.round(opts.maxBytes / (1024 * 1024))} MB.`;
  return null;
}
