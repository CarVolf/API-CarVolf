import { describe, expect, it } from "vitest";
import { inOurBlobStore } from "@bms-carvolf/core/server/storage";

/* Stored-file checks accept only this project's Blob store, not any Vercel Blob store (finding F-13). */
const token = "vercel_blob_rw_AbC123xyz_notarealsecret";
const ours = "https://abc123xyz.public.blob.vercel-storage.com";

describe("inOurBlobStore", () => {
  it("accepts files in this project's store", () => {
    expect(inOurBlobStore(`${ours}/attachments/a.pdf`, token)).toBe(true);
  });

  it("refuses other stores, look-alike hosts and odd URLs", () => {
    for (const url of [
      "https://evil123.public.blob.vercel-storage.com/attachments/a.pdf",
      "https://abc123xyz.public.blob.vercel-storage.com.evil.example/a.pdf",
      "http://abc123xyz.public.blob.vercel-storage.com/a.pdf",
      "https://user:pw@abc123xyz.public.blob.vercel-storage.com/a.pdf",
      "https://abc123xyz.public.blob.vercel-storage.com:8443/a.pdf",
      "/uploads/attachments/a.pdf",
      "not a url",
    ]) {
      expect(inOurBlobStore(url, token), url).toBe(false);
    }
  });

  it("refuses everything without a usable token", () => {
    expect(inOurBlobStore(`${ours}/a.pdf`, undefined)).toBe(false);
    expect(inOurBlobStore(`${ours}/a.pdf`, "garbage")).toBe(false);
  });
});
