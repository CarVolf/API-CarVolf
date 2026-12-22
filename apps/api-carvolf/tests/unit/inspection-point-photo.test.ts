import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { IMAGE_MAX_BYTES } from "@bms-carvolf/utils/image-fit";

/*
 * The inspection-point photo, end to end: the real route, addInspectionPointToSheet and storage
 * (local files). The session, rate limit and the database write are faked.
 */
const workflow = vi.hoisted(() => ({ addInspectionPoint: vi.fn() }));
vi.mock("@bms-carvolf/core/features/job-sheets/workflow", () => workflow);
vi.mock("@bms-carvolf/core/env", () => ({ mobileApiEnabled: () => true }));
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({ limitByUser: async () => ({ allowed: true }), RATE_LIMITS: { mobileApiUser: {} } }));
vi.mock("@bms-carvolf/core/server/db", () => ({ db: { transaction: async (run: (tx: unknown) => unknown) => run({}) } }));
vi.mock("@bms-carvolf/core/server/auth/session", () => {
  const ctx = async () => ({ user: { id: "u1" }, garage: { id: "g1" } });
  return { ForbiddenError: class extends Error {}, getContext: ctx, assertCan: ctx };
});

const WO = "0190a3f0-0000-7000-8000-000000000001";

/** Random pixels: the hardest thing to compress, so a real test of the size limit. */
function noise(width: number, height: number, channels: 3 | 4) {
  return sharp(randomBytes(width * height * channels), { raw: { width, height, channels } });
}

async function post(bytes: Buffer, type: string) {
  const { POST } = await import("@/app/api/v1/job-cards/[id]/inspection-points/route");
  const form = new FormData();
  form.set("title", "Front brake pads");
  form.set("result", "issue");
  form.set("photo", new File([new Uint8Array(bytes)], "pad", { type }));
  const request = new Request(`http://x/api/v1/job-cards/${WO}/inspection-points`, { method: "POST", headers: { authorization: "Bearer t.s" }, body: form });
  return POST(request, { params: Promise.resolve({ id: WO }) });
}

let dir = "";
const storedFiles = async () => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));

beforeAll(() => {
  // Local files only: a token in the shell must never send a test photo to the real Blob store.
  delete process.env.BLOB_READ_WRITE_TOKEN;
});
beforeEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = await mkdtemp(path.join(tmpdir(), "cv-inspection-"));
  process.env.LOCAL_UPLOAD_DIR = dir;
  workflow.addInspectionPoint.mockReset().mockResolvedValue({ id: "p1", number: "CVG001_0214" });
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("POST /api/v1/job-cards/{id}/inspection-points photo", () => {
  it("stores a photo within the limit byte for byte", async () => {
    const photo = await noise(200, 150, 3).jpeg().toBuffer();
    expect(photo.length).toBeLessThan(IMAGE_MAX_BYTES);
    expect((await post(photo, "image/jpeg")).status).toBe(201);
    const files = await storedFiles();
    expect(files).toHaveLength(1);
    expect((await readFile(files[0]!)).equals(photo)).toBe(true);
  });

  it("stores a photo over the limit within it", async () => {
    const photo = await noise(1800, 1200, 3).jpeg({ quality: 90 }).toBuffer();
    expect(photo.length).toBeGreaterThan(IMAGE_MAX_BYTES);
    expect((await post(photo, "image/jpeg")).status).toBe(201);
    const [file] = await storedFiles();
    expect((await readFile(file!)).length).toBeLessThanOrEqual(IMAGE_MAX_BYTES);
  }, 60_000);

  it("keeps a transparent PNG over the limit a transparent PNG", async () => {
    const photo = await noise(600, 600, 4).png().toBuffer();
    expect(photo.length).toBeGreaterThan(IMAGE_MAX_BYTES);
    expect((await post(photo, "image/png")).status).toBe(201);
    const [file] = await storedFiles();
    const stored = await readFile(file!);
    expect(stored.length).toBeLessThanOrEqual(IMAGE_MAX_BYTES);
    expect(await sharp(stored).metadata()).toMatchObject({ format: "png", hasAlpha: true });
  }, 60_000);

  it.each([
    ["within the limit", 1024],
    ["over the limit", IMAGE_MAX_BYTES + 1],
  ])("answers 422 for a photo %s that can't be decoded, and stores nothing", async (_name, size) => {
    // A real PNG signature followed by nothing a decoder can read.
    const broken = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(size, 7)]);
    const res = await post(broken, "image/png");
    expect(res.status).toBe(422);
    const message = "That file isn't a valid image of the chosen type. Export it again as PNG, JPG or WebP.";
    expect((await res.json()).error).toMatchObject({ message, fieldErrors: { photo: [message] } });
    expect(await storedFiles()).toEqual([]);
    expect(workflow.addInspectionPoint).not.toHaveBeenCalled();
  });
});
