/*
 * Server only: the last word on how big a stored image is. Whatever the browser or an older app
 * build sent, an image over its limit is re-encoded here, in its own format, at the best quality
 * that fits. An image already under the limit is stored byte for byte.
 */
import { fitToBytes, formatLimit } from "./image-fit";

export class ImageTooLargeError extends Error {
  constructor(maxBytes: number, svg = false) {
    super(svg ? `Keep the SVG under ${formatLimit(maxBytes)}.` : `This image can't be made smaller than ${formatLimit(maxBytes)}. Use a smaller image.`);
  }
}

/**
 * `bytes` as an image of `type` under `maxBytes`. JPEG and WebP keep their format at the highest
 * quality that fits; PNG is quantised to a palette (transparency kept) and then scaled; photos are
 * turned upright first, since re-encoding drops the EXIF orientation. Throws ImageTooLargeError when
 * it can't fit, and for an SVG over the limit (vector files can't be re-encoded).
 */
export async function fitImageBytes(bytes: Buffer, type: string, maxBytes: number): Promise<Buffer> {
  if (bytes.length <= maxBytes) return bytes;
  if (type === "image/svg+xml") throw new ImageTooLargeError(maxBytes, true);
  // Loaded only when an image needs re-encoding: sharp is a large native module, and importing it
  // at the top would load it with every page that imports storage.
  const { default: sharp } = await import("sharp");
  const meta = await sharp(bytes).metadata();
  const sourceLongSide = Math.max(meta.width ?? 0, meta.height ?? 0);
  if (!sourceLongSide) throw new ImageTooLargeError(maxBytes);
  const encode = (side: number, quality: number) => {
    const img = sharp(bytes).rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true });
    switch (type) {
      case "image/jpeg":
        return img.jpeg({ quality, mozjpeg: true }).toBuffer();
      case "image/webp":
        return img.webp({ quality, alphaQuality: Math.max(quality, 80) }).toBuffer();
      case "image/png":
        return img.png({ palette: true, quality, compressionLevel: 9, effort: 8 }).toBuffer();
      default:
        throw new Error(`Unsupported image type ${type}`);
    }
  };
  // Logos keep their full size if they can; photos start at the usual 1600 px.
  const longSide = type === "image/png" ? sourceLongSide : undefined;
  const out = await fitToBytes(sourceLongSide, { maxBytes, longSide }, encode, (b) => b.length);
  if (out.length > maxBytes) throw new ImageTooLargeError(maxBytes);
  return out;
}
