import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { shownSize } from "@bms-carvolf/core/features/platform/owner-emails/schemas";

// The signature module reads console settings through the db module, which checks the app's env
// on load. Placeholders only: nothing here connects.
beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://localhost:5432/unused");
  vi.stubEnv("BETTER_AUTH_SECRET", "unit-test-secret-unit-test-secret-1234");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
});
afterEach(() => vi.unstubAllEnvs());

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60" viewBox="0 0 200 60"><path d="M10 40 Q50 0 90 40 T190 30" stroke="#111827" stroke-width="4" fill="none"/></svg>`;

describe("email signature image", () => {
  it("draws an SVG to a PNG within 480 × 160, keeping its shape", async () => {
    const { signaturePng } = await import("@bms-carvolf/core/features/platform/owner-emails/signature");
    const r = await signaturePng(Buffer.from(SVG), "image/svg+xml");
    expect(r.png.subarray(1, 4).toString()).toBe("PNG");
    expect(r.width).toBeLessThanOrEqual(480);
    expect(r.height).toBeLessThanOrEqual(160);
    expect(Math.abs(r.width / r.height - 200 / 60)).toBeLessThan(0.05);
  });

  it("keeps a small PNG at its size and shrinks a big one", async () => {
    const { signaturePng } = await import("@bms-carvolf/core/features/platform/owner-emails/signature");
    const small = await sharp({ create: { width: 120, height: 40, channels: 4, background: "#00000000" } }).png().toBuffer();
    expect((await signaturePng(small, "image/png")).width).toBe(120);
    const big = await sharp({ create: { width: 2000, height: 500, channels: 4, background: "#ffffff" } }).png().toBuffer();
    const r = await signaturePng(big, "image/png");
    expect([r.width, r.height]).toEqual([480, 120]);
  });

  it("refuses an SVG with script or outside links, and a file that isn't what it says", async () => {
    const { signaturePng } = await import("@bms-carvolf/core/features/platform/owner-emails/signature");
    await expect(signaturePng(Buffer.from(SVG.replace("<path", "<script>alert(1)</script><path")), "image/svg+xml")).rejects.toThrow(/valid image/);
    await expect(signaturePng(Buffer.from(SVG.replace("<path", '<image href="https://evil.example/x.png"/><path')), "image/svg+xml")).rejects.toThrow(/valid image/);
    await expect(signaturePng(Buffer.from(SVG), "image/png")).rejects.toThrow(/valid image/);
    await expect(signaturePng(Buffer.from("GIF89a"), "image/gif")).rejects.toThrow(/PNG or SVG/);
  });

  it("shows the image at half its stored size, at most 240 px wide", () => {
    expect(shownSize({ width: 480, height: 160 })).toEqual({ width: 240, height: 80 });
    expect(shownSize({ width: 120, height: 40 })).toEqual({ width: 60, height: 20 });
  });

  it("puts the sign-off and image under the message, in HTML and plain text", async () => {
    const { ownerMessageEmail } = await import("@bms-carvolf/core/server/email/templates");
    const m = ownerMessageEmail({
      kind: "update",
      name: "Rakesh Agarwal",
      garageName: "Shree Auto Care",
      subject: "What's new",
      heading: "What's new",
      message: "Faster job cards.",
      signature: { text: "Regards,\nAnita Rao", image: { url: "/uploads/platform/signatures/u/s.png", width: 240, height: 80 } },
    });
    expect(m.html).toContain("Regards,<br>Anita Rao");
    // The image sits under the sign-off.
    expect(m.html.indexOf("Anita Rao")).toBeLessThan(m.html.indexOf('alt="Signature"'));
    expect(m.html).toMatch(/<img src="http:\/\/localhost:3000\/uploads\/platform\/signatures\/u\/s\.png" alt="Signature" width="240" height="80"/);
    expect(m.text).toContain("Regards,\nAnita Rao");
  });

  it("keeps up to 3 signatures and reads the single one saved before", async () => {
    const { parseSignatures } = await import("@bms-carvolf/core/features/platform/owner-emails/signature");
    const image = { url: "/uploads/s.png", width: 240, height: 80 };
    expect(parseSignatures({ text: "Regards,\nAnita", image })).toEqual([{ id: "sig-1", text: "Regards,\nAnita", image }]);
    const items = ["a", "b", "c", "d"].map((t) => ({ id: `id-${t}`, text: t, image: null }));
    expect(parseSignatures({ items }).map((x) => x.id)).toEqual(["id-a", "id-b", "id-c"]);
    expect(parseSignatures({ items: [{ id: "x", text: " ", image: null }] })).toEqual([]);
    expect(parseSignatures(undefined)).toEqual([]);
  });
});
