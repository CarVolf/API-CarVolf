import "server-only";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { copy, del, put } from "@vercel/blob";
import { contentMatchesType } from "@/lib/images";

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

export class ImageContentError extends Error {
  constructor() {
    super("That file isn't a valid image of the chosen type. Export it again as PNG, JPG or WebP.");
  }
}

const EXT: Record<string, string> ={ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

/** Local uploads are for development and tests only; production always uses Vercel Blob. */
const LOCAL_ALLOWED = process.env.NODE_ENV !== "production";

function localDir() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.LOCAL_UPLOAD_DIR ?? path.join(process.cwd(), "public", "uploads"));
}

/**
 * The disk path for a stored file, `rel` being what follows /uploads/. It must stay inside the
 * uploads folder. Marked turbopackIgnore: the folder is only known at run time (LOCAL_UPLOAD_DIR),
 * and without the mark Vercel's build traces the whole project into the server bundle.
 */
function localPath(rel: string): string {
  const base = localDir();
  const full = path.resolve(/*turbopackIgnore: true*/ base, rel);
  if (!full.startsWith(base + path.sep)) throw new Error("Not a stored image");
  return full;
}

/** Store an image under `folder` (e.g. "garages/<id>/logo") and return its public URL. */
export async function putPublicImage(folder: string, file: File): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error(`Unsupported image type ${file.type}`);
  // The declared type comes from the browser; check the bytes really are that image.
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!contentMatchesType(bytes, file.type)) throw new ImageContentError();
  const safeFolder = folder.replace(/[^a-z0-9/_-]/gi, "");
  const name = `${safeFolder}/${randomUUID()}.${ext}`;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) {
    const blob = await put(name, bytes, { access: "public", contentType: file.type, addRandomSuffix: false, token });
    return blob.url;
  }
  if (!LOCAL_ALLOWED) throw new StorageNotConfiguredError();
  const target = localPath(name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return `/uploads/${name}`;
}

const BLOB_URL = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

/**
 * Copy a file this module stored into `folder`, keeping its file name, and return the copy's
 * URL. The original stays until the caller deletes it (after it has saved the new URL), so a
 * failure part way never loses the file. Throws if the source isn't one of ours.
 */
export async function copyPublicImage(url: string, folder: string): Promise<string> {
  const base = url.split("/").pop() ?? "";
  if (!/^[a-z0-9-]+\.(png|jpg|webp|svg)$/i.test(base)) throw new Error("Not a stored image");
  const name = `${folder.replace(/[^a-z0-9/_-]/gi, "")}/${base}`;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token && BLOB_URL.test(url)) {
    const blob = await copy(url, name, { access: "public", addRandomSuffix: false, allowOverwrite: true, token });
    return blob.url;
  }
  if (LOCAL_ALLOWED && url.startsWith("/uploads/") && !url.includes("..")) {
    const target = localPath(name);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(localPath(url.slice("/uploads/".length)), target);
    return `/uploads/${name}`;
  }
  throw new Error("Not a stored image");
}

/** Remove a file this module stored. Best effort: a missing file is not an error. */
export async function deletePublicImage(url: string | null | undefined): Promise<void> {
  if (!url) return;
  try {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (token && BLOB_URL.test(url)) {
      await del(url, { token });
      return;
    }
    if (LOCAL_ALLOWED && url.startsWith("/uploads/") && !url.includes("..")) await unlink(localPath(url.slice("/uploads/".length)));
  } catch {
    // The old file staying behind costs a few KB; never fail the user's change for it.
  }
}
