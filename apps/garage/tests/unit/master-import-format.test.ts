import { describe, expect, it } from "vitest";
import { toCsv } from "@bms-carvolf/core/lib/csv";
import { cleanCell, gstToBp, headerKey, parseCsv, rupeesCell, yesNo } from "@bms-carvolf/core/features/platform/masters/import-format";

describe("master import file format", () => {
  it("parses quoted cells, escaped quotes, commas, newlines, CRLF and a BOM", () => {
    const text = '﻿Name,Note\r\n"Brake pads, front","He said ""fit"" it"\r\n"Two\nlines",x\n';
    expect(parseCsv(text)).toEqual([
      ["Name", "Note"],
      ["Brake pads, front", 'He said "fit" it'],
      ["Two\nlines", "x"],
    ]);
  });

  it("reads back what the CSV export writes, formula escapes included", () => {
    const rows = [["-ZZ Dash", "=SUM(A1)", "-12.50", "Maruti Suzuki - Swift; Hyundai - i20"]];
    const grid = parseCsv(toCsv(["A", "B", "C", "D"], rows));
    expect(grid[1]!.map(cleanCell)).toEqual(rows[0]);
  });

  it("matches headers ignoring case, spaces and punctuation", () => {
    expect(headerKey(" GST % ")).toBe(headerKey("gst_percent".replace("_percent", "")));
    expect(headerKey("Fits Models")).toBe(headerKey("fits_models"));
  });

  it("reads Yes/No, GST and rupee cells", () => {
    expect([yesNo("Yes", false), yesNo("n", true), yesNo("", true), yesNo("maybe", false)]).toEqual([true, false, true, null]);
    expect([gstToBp("18"), gstToBp("18%"), gstToBp("0.18"), gstToBp("5.0"), gstToBp(""), gstToBp("abc")]).toEqual([1800, 1800, 1800, 500, null, NaN]);
    expect(rupeesCell("₹1,499.50")).toBe("1499.50");
  });
});

describe("trimGrid", () => {
  it("drops empty cells at the end of rows and empty rows at the end", async () => {
    const { trimGrid } = await import("@bms-carvolf/core/features/platform/masters/import-format");
    expect(trimGrid([["Name", "", " "], ["A", "", "B", ""], ["", ""], []])).toEqual([["Name"], ["A", "", "B"]]);
  });
});
