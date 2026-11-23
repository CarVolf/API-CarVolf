import { describe, expect, it } from "vitest";
import { BRAND_IMAGE_TYPES, COVER_MAX_BYTES, ICON_MAX_BYTES, IMAGE_TYPES, imageProblem } from "@/lib/images";
import { readBrandAssets } from "@/features/platform/branding/assets";

describe("uploaded images", () => {
  it("accepts PNG, JPG and WebP within the size", () => {
    expect(imageProblem({ type: "image/png", size: 1000 }, { maxBytes: ICON_MAX_BYTES, types: IMAGE_TYPES })).toBeNull();
    expect(imageProblem({ type: "image/webp", size: COVER_MAX_BYTES }, { maxBytes: COVER_MAX_BYTES, types: IMAGE_TYPES })).toBeNull();
  });

  it("refuses empty, wrong-type and oversized files", () => {
    expect(imageProblem(null, { maxBytes: ICON_MAX_BYTES, types: IMAGE_TYPES })).toMatch(/Choose/);
    expect(imageProblem({ type: "image/svg+xml", size: 10 }, { maxBytes: ICON_MAX_BYTES, types: IMAGE_TYPES })).toMatch(/PNG, JPG or WebP/);
    expect(imageProblem({ type: "application/pdf", size: 10 }, { maxBytes: ICON_MAX_BYTES, types: BRAND_IMAGE_TYPES })).toMatch(/SVG/);
    expect(imageProblem({ type: "image/png", size: ICON_MAX_BYTES + 1 }, { maxBytes: ICON_MAX_BYTES, types: IMAGE_TYPES })).toMatch(/1 MB/);
  });

  it("allows SVG only for brand logos", () => {
    expect(imageProblem({ type: "image/svg+xml", size: 10 }, { maxBytes: ICON_MAX_BYTES, types: BRAND_IMAGE_TYPES })).toBeNull();
  });

  it("reads stored brand assets, dropping anything invalid", () => {
    expect(readBrandAssets({ garageIcon: "/uploads/a.png", nope: "x" })).toEqual({ garageIcon: "/uploads/a.png" });
    expect(readBrandAssets({ garageIcon: 42 })).toEqual({});
    expect(readBrandAssets(null)).toEqual({});
  });
});
