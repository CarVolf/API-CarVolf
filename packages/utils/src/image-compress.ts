/*
 * Browser only: make a picked image small before it is uploaded, so a phone photo doesn't send
 * megabytes over a workshop connection. The server makes the final fit (sharp quantises PNG far
 * better than a canvas can), so this keeps each format as it is:
 *   A file already under its limit: untouched.
 *   JPEG and WebP over `maxBytes`: the highest quality that fits (see fitToBytes), at most `longSide` px.
 *   PNG over `sendLimit`: scaled down until it is under it (canvas PNG has no quality setting).
 *   SVG and anything else: untouched.
 * `convertTo: "image/jpeg"` (photos) turns a PNG or WebP into a JPEG too, on white.
 */
import { fitToBytes, PHOTO_LONG_SIDE } from "./image-fit";

const QUALITY_TYPES = ["image/jpeg", "image/webp"];

export async function compressImage(
  file: File,
  opts: { maxBytes: number; sendLimit: number; longSide?: number; convertTo?: "image/jpeg" },
): Promise<File> {
  if (file.type !== "image/png" && !QUALITY_TYPES.includes(file.type)) return file;
  const type = opts.convertTo ?? file.type;
  const lossless = type === "image/png";
  const limit = lossless ? opts.sendLimit : opts.maxBytes;
  if (type === file.type && file.size <= limit) return file;
  const longSide = opts.longSide ?? PHOTO_LONG_SIDE;

  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const sourceLongSide = Math.max(bitmap.width, bitmap.height);
    const encode = async (side: number, quality: number) => {
      const scale = side / sourceLongSide;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas");
      ctx.imageSmoothingQuality = "high";
      if (type !== file.type) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality / 100));
      // A browser that can't write this format hands back a PNG instead: keep the original then.
      if (!blob || blob.type !== type) throw new UnsupportedEncodingError();
      return blob;
    };
    const blob = await fitToBytes(sourceLongSide, { maxBytes: limit, longSide: lossless ? sourceLongSide : longSide, lossless }, encode, (b) => b.size);
    // Never send something bigger than what was picked, unless the type had to change.
    if (type === file.type && blob.size >= file.size) return file;
    const name = type === file.type ? file.name : `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`;
    return new File([blob], name, { type, lastModified: file.lastModified });
  } catch (err) {
    if (err instanceof UnsupportedEncodingError) return file;
    throw err;
  } finally {
    bitmap.close();
  }
}

class UnsupportedEncodingError extends Error {}
