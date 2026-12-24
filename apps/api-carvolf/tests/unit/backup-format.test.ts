import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/*
 * Backup files made before 22 Dec 2026 ("CVBAK", readable manifest) must keep opening next to the
 * current ones ("CVG01", encrypted manifest). The older file is built here byte by byte, because
 * packBackup only writes the current format.
 */
vi.stubEnv("BACKUP_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
vi.stubEnv("DATABASE_URL", process.env.DATABASE_URL || "postgres://unused:unused@localhost:1/unused");
vi.stubEnv("BETTER_AUTH_SECRET", process.env.BETTER_AUTH_SECRET || "unit-test-secret-not-used-anywhere-000000");
vi.stubEnv("BETTER_AUTH_URL", process.env.BETTER_AUTH_URL || "http://localhost:3000");

const meta = {
  garageId: "0198d0c0-0000-7000-8000-000000000001",
  garageCode: "CVG001",
  garageName: "Shree Motors, Pune",
  kind: "manual" as const,
  createdAt: "2026-12-20T02:30:00.000Z",
  createdBy: null,
  tables: { customer: { rows: 2, columns: ["id", "name"] } },
};
const lines = ['{"id":"1","name":"Asha"}', '{"id":"2","name":"Ravi"}'];

let format: typeof import("@bms-carvolf/core/server/backup/format");
let crypto: typeof import("@bms-carvolf/core/server/backup/crypto");

beforeAll(async () => {
  format = await import("@bms-carvolf/core/server/backup/format");
  crypto = await import("@bms-carvolf/core/server/backup/crypto");
});
afterAll(() => vi.unstubAllEnvs());

function legacyFile(): Buffer {
  const { dataKey, envelope } = crypto.newDataKey();
  const head = { ...meta, format: 1, schema: "0054_part_warranty", encryption: envelope };
  const sealed = crypto.encryptWith(dataKey, gzipSync(Buffer.from(lines.map((l) => `customer\t${l}`).join("\n"))), Buffer.from(JSON.stringify(head)));
  const manifest = Buffer.from(JSON.stringify({ ...head, encryption: { ...envelope, iv: sealed.iv.toString("base64"), tag: sealed.tag.toString("base64") } }));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(manifest.length);
  return Buffer.concat([Buffer.from("CVBAK\n"), length, manifest, sealed.data]);
}

const currentFile = () => format.packBackup(meta, new Map([["customer", lines]]));

/** A copy with one byte changed at `at` (from the end when negative). */
function flip(file: Buffer, at: number): Buffer {
  const copy = Buffer.from(file);
  const i = at < 0 ? copy.length + at : at;
  copy[i] = copy[i]! ^ 1;
  return copy;
}

describe("backup file format", () => {
  it("writes CVG01 files that open again and don't show the garage or its row counts", () => {
    const file = currentFile();
    expect(file.subarray(0, 6).toString()).toBe("CVG01\n");
    for (const text of [meta.garageCode, meta.garageName, meta.garageId, "customer"]) expect(file.includes(text), text).toBe(false);
    const { manifest, rows } = format.unpackBackup(file);
    expect(manifest).toMatchObject({ ...meta, schema: format.currentSchemaTag() });
    expect(rows.get("customer")).toEqual(lines);
  });

  it("still opens an older CVBAK file", () => {
    const { manifest, rows } = format.unpackBackup(legacyFile());
    expect(manifest).toMatchObject({ ...meta, schema: "0054_part_warranty" });
    expect(rows.get("customer")).toEqual(lines);
  });

  it("refuses a file of either format that was changed after it was made", () => {
    const current = currentFile();
    const manifestStart = 6 + 4 + current.readUInt32BE(6) + 4;
    expect(() => format.unpackBackup(flip(current, manifestStart + 40))).toThrow(format.BackupFileError);
    expect(() => format.unpackBackup(flip(current, -1))).toThrow(format.BackupFileError);

    const legacy = legacyFile();
    const renamed = Buffer.from(legacy);
    renamed.write("CVG002", renamed.indexOf("CVG001"));
    expect(() => format.unpackBackup(renamed)).toThrow(format.BackupFileError);
    expect(() => format.unpackBackup(flip(legacy, -1))).toThrow(format.BackupFileError);
  });

  it("refuses a cut-off file and one that isn't a backup", () => {
    expect(() => format.unpackBackup(currentFile().subarray(0, 60))).toThrow(format.BackupFileError);
    expect(() => format.unpackBackup(Buffer.from("PK\u0003\u0004 an Excel workbook"))).toThrow("This isn't a CarVolf backup file.");
  });
});
