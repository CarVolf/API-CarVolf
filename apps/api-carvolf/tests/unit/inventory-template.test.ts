import { describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { readSheet } from "read-excel-file/node";

/*
 * The Inventory Master template (.xlsx): its first sheet is what the import reads, the Category and
 * Brand dropdowns point at the Parts Master lists on a hidden sheet, and the download route is
 * Super Admin only.
 */

const state = vi.hoisted(() => ({ ctx: null as null | { user: { id: string }; platform: { role: string; areas: string[] } }, audits: [] as unknown[], limited: false }));

vi.mock("@bms-carvolf/core/server/auth/session", () => {
  class ForbiddenError extends Error {}
  return {
    ForbiddenError,
    // As in session.ts: the area, then Super Admin.
    assertPlatform: async (area?: string, opts: { superAdmin?: boolean } = {}) => {
      const ctx = state.ctx;
      if (!ctx?.platform) throw new ForbiddenError();
      if (area && !ctx.platform.areas.includes(area)) throw new ForbiddenError();
      if (opts.superAdmin && ctx.platform.role !== "super_admin") throw new ForbiddenError("Only a Super Admin can do that.");
      return ctx;
    },
    assertCan: async () => {
      throw new Error("not used");
    },
  };
});
vi.mock("@bms-carvolf/core/server/rate-limit", () => ({
  limitByUser: async () => (state.limited ? { allowed: false, retryAfter: 30 } : { allowed: true }),
  RATE_LIMITS: { exportUser: {} },
  tooManyResponse: () => new Response("Too many", { status: 429 }),
}));
vi.mock("@bms-carvolf/core/server/platform-audit", () => ({ logPlatformActivity: async (_db: unknown, _ctx: unknown, _g: unknown, e: unknown) => void state.audits.push(e) }));
vi.mock("@bms-carvolf/core/server/audit", () => ({ logActivity: async () => undefined }));
vi.mock("@bms-carvolf/core/server/db", () => ({
  // The three list queries (categories, brands, models), then the current items.
  db: {
    execute: vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ name: "Brakes" }, { name: "Filters" }] })
      .mockResolvedValueOnce({ rows: [{ name: "A&B <Auto>" }, { name: "Bosch" }] })
      .mockResolvedValueOnce({ rows: [{ name: "Maruti Suzuki - Swift" }] })
      .mockResolvedValueOnce({
        rows: [
          { part_number: "CV-BRK-001", name: "Brake pads - front", type: "part", category: "Brakes", brand: "Bosch", unit: "set", hsn_code: "0401", tax_rate: 1800, mrp: "125050", selling_price: null, is_universal: false, fits: "Maruti Suzuki - Swift", is_active: true, description: null },
        ],
      }),
  },
}));

const { buildXlsx, columnLetter, xmlEscape } = await import("@bms-carvolf/core/lib/xlsx");
const { inventoryTemplateBook, TEMPLATE_SHEETS } = await import("@bms-carvolf/core/features/platform/masters/inventory-template");
const { IMPORT_LISTS } = await import("@bms-carvolf/core/features/platform/masters/import-columns");
const { IMPORT_ROW_LIMIT, trimGrid } = await import("@bms-carvolf/core/features/platform/masters/import-format");
const { GET } = await import("@/app/api/files/admin/master/inventory/template/route");

const HEADERS = IMPORT_LISTS.inventory.columns.map((c) => c.header);
const LISTS = { categories: ["Brakes", "Filters", "Oils & Fluids"], brands: ["A&B <Auto>", "Bosch", "Mahle, India"], models: ["Maruti Suzuki - Swift", "Hyundai - i20"] };
const col = (h: string) => columnLetter(HEADERS.indexOf(h));

function parts(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  return (name: string) => strFromU8(files[name]!);
}

/** The first sheet as the Import dialog reads it (import-ui.tsx → readGrid). */
async function importGrid(bytes: Uint8Array, sheet?: string) {
  const options = { parseNumber: (s: string) => s };
  const rows = sheet ? await readSheet<string>(Buffer.from(bytes), sheet, options) : await readSheet<string>(Buffer.from(bytes), options);
  return trimGrid(rows.map((r) => r.map((v) => (v == null ? "" : String(v)))));
}

describe("xlsx writer", () => {
  it("names columns A, Z, AA, AZ, BA", () => {
    expect([0, 25, 26, 51, 52].map(columnLetter)).toEqual(["A", "Z", "AA", "AZ", "BA"]);
  });

  it("escapes markup and drops characters XML can't hold", () => {
    expect(xmlEscape(`A&B <"Auto">\u0001`)).toBe("A&amp;B &lt;&quot;Auto&quot;&gt;");
  });

  it("refuses an inline dropdown Excel would cut or split", () => {
    expect(() => buildXlsx({ sheets: [{ name: "S", rows: [["a"]], validations: [{ sqref: "A2", list: ["a,b"] }] }] })).toThrow(/commas/);
    expect(() => buildXlsx({ sheets: [{ name: "S", rows: [["a"]], validations: [{ sqref: "A2", list: Array.from({ length: 60 }, (_, i) => `Value${i}`) }] }] })).toThrow(/255/);
    expect(() => buildXlsx({ sheets: [{ name: "S", rows: [], hidden: true }] })).toThrow(/first sheet/);
  });
});

describe("inventory template", () => {
  const bytes = buildXlsx(inventoryTemplateBook(LISTS));
  const xml = parts(bytes);

  it("has the import's columns as the first sheet's header, so the import reads it unchanged", async () => {
    expect(await importGrid(bytes)).toEqual([HEADERS]);
  });

  it("keeps the template first and visible, and hides the lists sheet", () => {
    const sheets = [...xml("xl/workbook.xml").matchAll(/<sheet name="([^"]+)" sheetId="\d+"( state="hidden")?/g)].map((m) => [m[1], Boolean(m[2])]);
    expect(sheets).toEqual([
      [TEMPLATE_SHEETS.data, false],
      [TEMPLATE_SHEETS.help, false],
      [TEMPLATE_SHEETS.models, false],
      [TEMPLATE_SHEETS.lists, true],
    ]);
    expect(xml("xl/worksheets/sheet1.xml")).toContain('tabSelected="1"');
  });

  it("lists every category and brand, escaped, on the hidden sheet behind the workbook names", async () => {
    expect(xml("xl/workbook.xml")).toContain('<definedName name="Categories">Lists!$A$2:$A$4</definedName>');
    expect(xml("xl/workbook.xml")).toContain('<definedName name="Brands">Lists!$B$2:$B$4</definedName>');
    expect(await importGrid(bytes, TEMPLATE_SHEETS.lists)).toEqual([
      ["Categories", "Brands"],
      ["Brakes", "A&B <Auto>"],
      ["Filters", "Bosch"],
      ["Oils & Fluids", "Mahle, India"],
    ]);
  });

  it("puts dropdowns on Category, Brand, Type, Unit, GST %, Universal and Active for every importable row", () => {
    const sheet = xml("xl/worksheets/sheet1.xml");
    const rule = (h: string) => sheet.match(new RegExp(`<dataValidation [^>]*sqref="${col(h)}2:${col(h)}${IMPORT_ROW_LIMIT + 1}">(.*?)</dataValidation>`))?.[1];
    expect(rule("Category")).toBe("<formula1>Categories</formula1>");
    expect(rule("Brand")).toBe("<formula1>Brands</formula1>");
    expect(rule("Type")).toBe('<formula1>&quot;Part,Consumable,Tool,Other&quot;</formula1>');
    expect(rule("Unit")).toBe('<formula1>&quot;nos,litre,can,set,pair&quot;</formula1>');
    expect(rule("GST %")).toBe('<formula1>&quot;0,5,12,18,28,40&quot;</formula1>');
    expect(rule("Universal")).toBe('<formula1>&quot;Yes,No&quot;</formula1>');
    expect(rule("Active")).toBe('<formula1>&quot;Yes,No&quot;</formula1>');
    // Free-text columns get a hint, not a list.
    expect(rule("Fits Models")).toBe("");
    expect(sheet).toMatch(new RegExp(`<dataValidation allowBlank="1" showInputMessage="1" promptTitle="Fits Models" prompt="[^"]*Make - Model[^"]*" sqref="${col("Fits Models")}2:`));
  });

  it("formats Part Number and HSN Code as text so Excel keeps leading zeros", () => {
    const sheet = xml("xl/worksheets/sheet1.xml");
    for (const h of ["Part Number", "HSN Code"]) {
      const n = HEADERS.indexOf(h) + 1;
      expect(sheet).toMatch(new RegExp(`<col min="${n}" max="${n}" width="[\\d.]+"( customWidth="1")? style="2"/>`));
    }
    expect(xml("xl/styles.xml")).toContain('numFmtId="49"');
  });

  it("lists models to copy into Fits Models", async () => {
    expect(await importGrid(bytes, TEMPLATE_SHEETS.models)).toEqual([["Make - Model"], ["Maruti Suzuki - Swift"], ["Hyundai - i20"]]);
  });

  it("leaves Category or Brand free text when the Parts Master has none", () => {
    const empty = parts(buildXlsx(inventoryTemplateBook({ categories: [], brands: ["Bosch"], models: [] })));
    expect(empty("xl/workbook.xml")).not.toContain('name="Categories"');
    expect(empty("xl/worksheets/sheet1.xml")).not.toContain("<formula1>Categories</formula1>");
    expect(empty("xl/worksheets/sheet1.xml")).toContain("<formula1>Brands</formula1>");
  });

  it("reads a filled row back as the import's grid", async () => {
    const book = inventoryTemplateBook(LISTS);
    const row = HEADERS.map((h) => ({ Name: "Brake pads - front", Type: "Part", Category: "Brakes", Brand: "A&B <Auto>", Unit: "set", "HSN Code": "0401", "GST %": "18", MRP: "1250.50", Universal: "Yes", Active: "Yes" })[h] ?? "");
    book.sheets[0]!.rows.push(row);
    const grid = await importGrid(buildXlsx(book));
    expect(grid[1]).toEqual(trimGrid([row])[0]);
  });
});

describe("GET /admin/master/inventory/template", () => {
  const request = () => new Request("http://localhost/admin/master/inventory/template");
  const user = (role: string, areas: string[]) => ({ user: { id: "u1" }, platform: { role, areas } });

  it("refuses a console Admin with the Parts Master area, and anyone signed out", async () => {
    state.ctx = user("admin", ["parts_master"]);
    const res = await GET(request());
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("Only a Super Admin can do that.");
    state.ctx = null;
    expect((await GET(request())).status).toBe(403);
    expect(state.audits).toHaveLength(0);
  });

  it("sends a Super Admin the .xlsx with the live lists, and logs it", async () => {
    state.ctx = user("super_admin", ["parts_master"]);
    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="inventory-master-template-\d{4}-\d{2}-\d{2}\.xlsx"$/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    // Every current item under the header, as Download Current List writes it, so an update keeps the fields it doesn't change.
    expect(await importGrid(bytes)).toEqual([HEADERS, ["CV-BRK-001", "Brake pads - front", "Part", "Brakes", "Bosch", "set", "0401", "18", "1250.50", "", "No", "Maruti Suzuki - Swift", "Yes"]]);
    expect(await importGrid(bytes, TEMPLATE_SHEETS.lists)).toEqual([
      ["Categories", "Brands"],
      ["Brakes", "A&B <Auto>"],
      ["Filters", "Bosch"],
    ]);
    expect(state.audits).toEqual([{ action: "export", entityType: "master_template", summary: "Downloaded the Inventory Master template (1 item, 2 categories, 2 brands)" }]);
  });

  it("is rate-limited like other exports", async () => {
    state.limited = true;
    expect((await GET(request())).status).toBe(429);
    state.limited = false;
  });
});
