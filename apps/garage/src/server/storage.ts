import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, put } from "@vercel/blob";

/*
 * Public file storage for images (brand logos, garage icons and covers). One module so the
 * backing service can change in one place.
 *
 * - With BLOB_READ_WRITE_TOKEN (Vercel Blob store linked to the project): files go to Vercel Blob
 *   and the stored value is the file's public URL.
 * - Without it, outside production: files are written under public/uploads (or LOCAL_UPLOAD_DIR)
 *   and served by Next at /uploads/…, so local dev and tests need no account.
 * - Production without a token refuses uploads with a clear message.
 *
 * Paths are always built here from a fixed folder and a random name; nothing from the
 * uploaded file's name reaches the path.
 */

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("File storage isn't set up yet. Ask CarVolf support to switch it on.");
  }
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

function localDir() {
  return process.env.LOCAL_UPLOAD_DIR ?? path.join(process.cwd(), "public", "uploads");
}

/** Store an image under `folder` (e.g. "garages/<id>/logo") and return its public URL. */
export async function putPublicImage(folder: string, file: File): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error(`Unsupported image type ${file.type}`);
  const safeFolder = folder.replace(/[^a-z0-9/_-]/gi, "");
  const name = `${safeFolder}/${randomUUID()}.${ext}`;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) {
    const blob = await put(name, file, { access: "public", contentType: file.type, addRandomSuffix: false, token });
    return blob.url;
  }
  if (process.env.NODE_ENV === "production") throw new StorageNotConfiguredError();
  const target = path.join(localDir(), name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));
  return `/uploads/${name}`;
}

/** Remove a file this module stored. Best effort: a missing file is not an error. */
export async function deletePublicImage(url: string | null | undefined): Promise<void> {
  if (!url) return;
  try {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (token && /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url)) {
      await del(url, { token });
      return;
    }
    if (url.startsWith("/uploads/") && !url.includes("..")) await unlink(path.join(localDir(), url.slice("/uploads/".length)));
  } catch {
    // The old file staying behind costs a few KB; never fail the user's change for it.
  }
}
