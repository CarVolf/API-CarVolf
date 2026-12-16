import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { buildXlsx, columnLetters, escapeXml, sheetNames } from "@bms-carvolf/core/server/backup/xlsx";
import { fullCopyFileName, tableSheet } from "@bms-carvolf/core/server/backup/full-copy";
import { KEEP_LOCAL, ownBackupFiles } from "@bms-carvolf/core/features/backup/constants";

describe("xlsx writer", () => {
  it("names columns like Excel", () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnLetters)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
  });

  it("keeps sheet names legal and unique", () => {
    expect(sheetNames(["purchase_order_line", "a/b", "x".repeat(40), "X".repeat(40)])).toEqual(["purchase_order_line", "a b", "x".repeat(31), `${"X".repeat(29)} 2`]);
  });

  it("escapes XML and drops characters XML can't hold", () => {
    expect(escapeXml(`Brake <pads> & "shoes"\u0001`)).toBe("Brake &lt;pads&gt; &amp; &quot;shoes&quot;");
  });

  it("writes a workbook Excel can open: parts, sheets, numbers and text", () => {
    const file = buildXlsx([{ name: "part", columns: ["part_number", "selling_price", "is_universal", "meta"], rows: [["CV-FIL-001", 46000, true, { a: 1 }], ["CV-OIL-001", null, false, null]] }]);
    const files = unzipSync(file);
    expect(Object.keys(files).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
    expect(strFromU8(files["xl/workbook.xml"]!)).toContain('<sheet name="part" sheetId="1" r:id="rId1"/>');
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]!);
    expect(sheet).toContain('<c r="B2"><v>46000</v></c>');
    expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">CV-FIL-001</t></is></c>');
    expect(sheet).toContain('<c r="C2" t="b"><v>1</v></c>');
    expect(sheet).toContain("{&quot;a&quot;:1}");
    expect(sheet).not.toContain('r="B3"'); // empty cells are left out
  });
});

describe("full copy", () => {
  it("leaves out tokens and the attendance secret", () => {
    const s = tableSheet("vehicle", ["id", "registration_no", "qr_token"], [JSON.stringify({ id: "v1", registration_no: "RJ-14-CB-7781", qr_token: "secret-qr" })]);
    expect(s.columns).toEqual(["id", "registration_no"]);
    expect(s.rows).toEqual([["v1", "RJ-14-CB-7781"]]);

    const settings = tableSheet("garage_setting", ["key", "value"], [JSON.stringify({ key: "attendance", value: { token: "x" } }), JSON.stringify({ key: "inventory", value: { trackQuantity: false } })]);
    expect(settings.rows).toEqual([["attendance", "(left out)"], ["inventory", { trackQuantity: false }]]);
  });

  it("names the file in India time", () => {
    expect(fullCopyFileName("CVG001", new Date("2026-12-16T20:45:00Z"))).toBe("carvolf-cvg001-full-copy-2026-12-17-0215.xlsx");
  });
});

describe("this computer's folder", () => {
  it("keeps only this garage's backup files, newest first", () => {
    const names = ["carvolf-CVG001-2026-12-15-0230.cvbak", "notes.txt", "carvolf-CVG002-2026-12-16-0230.cvbak", "carvolf-CVG001-2026-12-16-0230.cvbak", "carvolf-CVG001-2026-12-16-0230.cvbak.crswap"];
    expect(ownBackupFiles(names, "CVG001")).toEqual(["carvolf-CVG001-2026-12-16-0230.cvbak", "carvolf-CVG001-2026-12-15-0230.cvbak"]);
    expect(KEEP_LOCAL).toBeGreaterThan(1);
  });
});
