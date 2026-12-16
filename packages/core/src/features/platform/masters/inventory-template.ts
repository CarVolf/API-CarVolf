import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../../../server/db";
import type { DbOrTx } from "../../../server/db/types";
import { buildXlsx, columnLetter, sheetRef, type XlsxValidation, type XlsxWorkbook } from "../../../lib/xlsx";
import { IMPORT_LISTS } from "./import-columns";
import { masterExport } from "./import-export";
import { IMPORT_ROW_LIMIT } from "./import-format";
import { GST_RATES, INVENTORY_TYPES, INVENTORY_UNITS } from "./schemas";

/*
 * The Inventory Master bulk-update template (Super Admin): an .xlsx whose first sheet has the
 * import columns (import-columns.ts) with dropdowns, filled with every current item (the same rows
 * as Download Current List). An import clears a field whose cell is blank on a row it updates, so
 * an update starts from the item's current values: change the cells to change, and add a new item
 * as a row with a blank Part Number. Category and Brand list the Parts Master's
 * categories and brands as they are when the file is downloaded (a hidden Lists sheet, through the
 * workbook names Categories and Brands); Type, Unit, GST %, Universal and Active list their fixed
 * values. The Import button reads the first sheet, and the import checks every name against the
 * database again, so a brand renamed or deleted after the download is reported on its row.
 *
 * Fits Models takes several models in one cell, which a dropdown can't do: the Models sheet lists
 * every "Make - Model" to copy from.
 */

export type InventoryTemplateLists = { categories: string[]; brands: string[]; models: string[] };
/** Current items in the import columns, one array of cells per row. */
export type InventoryTemplateRows = string[][];

export const TEMPLATE_SHEETS = { data: "Inventory", help: "Help", models: "Models", lists: "Lists" } as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Fixed dropdowns, in the spellings the import accepts. */
const FIXED_LISTS: Record<string, string[]> = {
  Type: INVENTORY_TYPES.map(cap),
  Unit: [...INVENTORY_UNITS],
  "GST %": GST_RATES.map((bp) => String(bp / 100)),
  Universal: ["Yes", "No"],
  Active: ["Yes", "No"],
};

/** Columns Excel must keep as typed text: part numbers and HSN codes like 0401. */
const TEXT_COLUMNS = ["Part Number", "HSN Code"];

const WIDTHS: Record<string, number> = { "Part Number": 18, Name: 32, Category: 24, Brand: 20, "Fits Models": 40, Description: 40 };

/** Input messages are capped at 255 characters by Excel. */
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The template workbook for these lists. Pure, so tests can build and read it back. */
export function inventoryTemplateBook(lists: InventoryTemplateLists, items: InventoryTemplateRows = []): XlsxWorkbook {
  const columns = IMPORT_LISTS.inventory.columns;
  const headers = columns.map((c) => c.header);
  const last = IMPORT_ROW_LIMIT + 1;
  const range = (header: string) => {
    const col = columnLetter(headers.indexOf(header));
    return `${col}2:${col}${last}`;
  };
  const listRef = (col: string, n: number) => `${sheetRef(TEMPLATE_SHEETS.lists)}!$${col}$2:$${col}$${n + 1}`;

  const names: XlsxWorkbook["names"] = [];
  if (lists.categories.length) names.push({ name: "Categories", ref: listRef("A", lists.categories.length) });
  if (lists.brands.length) names.push({ name: "Brands", ref: listRef("B", lists.brands.length) });

  const validations: XlsxValidation[] = columns.map((c) => {
    const v: XlsxValidation = { sqref: range(c.header) };
    const hint = [c.required ? "Required." : "", c.hint ? `${c.hint}.` : ""].filter(Boolean).join(" ");
    if (hint) v.prompt = { title: clip(c.header, 32), text: clip(hint, 255) };
    const fixed = FIXED_LISTS[c.header];
    if (fixed) {
      v.list = fixed;
      v.error = { title: clip(`Check ${c.header}`, 32), text: `Choose one of: ${fixed.join(", ")}.` };
    } else if (c.header === "Category" && lists.categories.length) {
      v.list = { range: "Categories" };
      v.error = { title: "Check Category", text: "Choose a part category from the list. Add new categories in the Parts Master first." };
    } else if (c.header === "Brand" && lists.brands.length) {
      v.list = { range: "Brands" };
      v.error = { title: "Check Brand", text: "Choose a brand from the list. Add new brands in the Parts Master first." };
    }
    return v;
  });

  const listRows: string[][] = [["Categories", "Brands"]];
  for (let i = 0; i < Math.max(lists.categories.length, lists.brands.length); i++) listRows.push([lists.categories[i] ?? "", lists.brands[i] ?? ""]);

  const help: string[][] = [
    ["Column", "Required", "What to enter"],
    ...columns.map((c) => [c.header, c.required ? "Yes" : "", c.hint ?? ""]),
    [],
    ["How the import reads this file"],
    [`The ${TEMPLATE_SHEETS.data} sheet holds every Inventory Master item as it was when this file was downloaded. Keep it the first sheet and keep the header row.`],
    ["To update items, change their cells. A row whose Part Number is already in the Inventory Master updates that item; rows you don't change stay as they are."],
    ["To add items, add rows with a blank Part Number: each gets the next CV- number. Nothing is deleted, and deleting a row here doesn't delete the item."],
    ["A blank cell clears that field on an item it updates, so leave the current values in place. Blank Fits Models keeps the item's current fits."],
    [`At most ${IMPORT_ROW_LIMIT.toLocaleString("en-IN")} rows per import. With more items, delete the rows you aren't changing and import the rest.`],
    ["Category and Brand list the Parts Master as it was when this file was downloaded. Download a new template after adding brands or categories."],
    [`Fits Models: copy Make - Model names from the ${TEMPLATE_SHEETS.models} sheet, separated by ; for several.`],
    ["Upload the file with Import on the Inventory Master page. Every row is checked before anything changes."],
  ];

  return {
    sheets: [
      { name: TEMPLATE_SHEETS.data, header: true, rows: [headers, ...items], widths: headers.map((h) => WIDTHS[h] ?? 14), textColumns: TEXT_COLUMNS.map((h) => headers.indexOf(h)), validations },
      { name: TEMPLATE_SHEETS.help, header: true, rows: help, widths: [16, 10, 80] },
      { name: TEMPLATE_SHEETS.models, header: true, rows: [["Make - Model"], ...lists.models.map((m) => [m])], widths: [40] },
      { name: TEMPLATE_SHEETS.lists, hidden: true, header: true, rows: listRows, widths: [30, 30] },
    ],
    names,
  };
}

/** The Parts Master's categories and brands, and every vehicle model, sorted by name. */
export async function inventoryTemplateLists(on: DbOrTx = db): Promise<InventoryTemplateLists> {
  const names = async (query: ReturnType<typeof sql>) => ((await on.execute(query)).rows as { name: string }[]).map((r) => r.name);
  // One after another: `on` may be a transaction, whose single connection runs one query at a time.
  const categories = await names(sql`select name from part_category_master order by lower(name)`);
  const brands = await names(sql`select name from part_brand_master order by lower(name)`);
  const models = await names(sql`select mk.name || ' - ' || m.name as name from vehicle_model m join vehicle_make mk on mk.id = m.make_id order by lower(mk.name), lower(m.name)`);
  return { categories, brands, models };
}

/** The template as .xlsx bytes, with the lists and items read now. */
export async function inventoryTemplate(on: DbOrTx = db): Promise<{ bytes: Uint8Array; lists: InventoryTemplateLists; items: number }> {
  const lists = await inventoryTemplateLists(on);
  const { rows } = await masterExport("inventory", on);
  const items = rows.map((r) => r.map((v) => (v == null ? "" : String(v))));
  return { bytes: buildXlsx(inventoryTemplateBook(lists, items)), lists, items: items.length };
}
