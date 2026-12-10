import { contentMatchesType, UPLOAD_MAX_BYTES } from "./images";

/*
 * Supporting files (PDFs and photos of documents) attached to console decisions. Pure, shared by
 * the file picker and the server action; the server always re-checks.
 */

export const ATTACHMENT_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export const ATTACHMENT_ACCEPT = ATTACHMENT_TYPES.join(",");

/** Null when the file is fine, otherwise a message for the person. */
export function attachmentProblem(file: { type: string; size: number } | null | undefined): string | null {
  if (!file || file.size === 0) return "Choose a file to attach.";
  if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type)) return "Attach a PDF, PNG, JPG or WebP file.";
  if (file.size > UPLOAD_MAX_BYTES) return `Keep the file under ${Math.round(UPLOAD_MAX_BYTES / (1024 * 1024))} MB.`;
  return null;
}

/** Whether the bytes are really the declared type (the browser guesses the type from the name). */
export function attachmentMatchesType(bytes: Uint8Array, type: string): boolean {
  if (type === "application/pdf") return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d; // %PDF-
  return contentMatchesType(bytes, type);
}

/** A file name safe to store and to send back in Content-Disposition: no paths, no control characters. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>|*?:]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  return cleaned || "attachment";
}

export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
