/*
 * Reading master import files (CSV or Excel) into a grid of strings, and the cell rules every
 * list shares. Pure functions: the browser parses the file with these, and the server re-checks
 * the grid it receives.
 */

/** Rows an import takes at most (the largest list, variants, has about 650). */
export const IMPORT_ROW_LIMIT = 2000;
export const IMPORT_COLUMN_LIMIT = 40;
export const IMPORT_CELL_LIMIT = 2000;

/** Parse RFC 4180 CSV (quoted cells, "" escapes, CRLF or LF). A leading BOM is dropped. */
export function parseCsv(text: string): string[][] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * One cell as the import reads it: trimmed, with the ' that our CSV export puts before text a
 * spreadsheet would run as a formula ('=, '+, '-, '@) taken off again, so exports round-trip.
 */
export function cleanCell(v: string | null | undefined): string {
  const s = (v ?? "").trim();
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
}

/**
 * Drop empty cells at the end of each row and empty rows at the end of the file. Spreadsheets
 * often carry formatted but empty columns far to the right.
 */
export function trimGrid(grid: string[][]): string[][] {
  const rows = grid.map((r) => {
    let end = r.length;
    while (end > 0 && (r[end - 1] ?? "").trim() === "") end--;
    return r.slice(0, end);
  });
  let last = rows.length;
  while (last > 0 && rows[last - 1]!.length === 0) last--;
  return rows.slice(0, last);
}

/** Request size the browser allows itself (the server's limit is 4 MB, with room for JSON). */
export const IMPORT_REQUEST_LIMIT = 3.5 * 1024 * 1024;

/** Drop rows with no text in any cell. */
export const nonEmptyRows = (grid: string[][]) => grid.filter((r) => r.some((c) => cleanCell(c) !== ""));

/** "GST %", "gst_percent", " Gst% " all compare equal. */
export const headerKey = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Yes/No cells: Yes, Y, True, 1 / No, N, False, 0. Blank gives `blank`; anything else null. */
export function yesNo(v: string, blank: boolean): boolean | null {
  const s = v.trim().toLowerCase();
  if (s === "") return blank;
  if (["yes", "y", "true", "1"].includes(s)) return true;
  if (["no", "n", "false", "0"].includes(s)) return false;
  return null;
}

/**
 * GST as basis points: "18", "18%", "18.0" → 1800. Excel's percent format stores 0.18, so a
 * fraction between 0 and 1 is read as a percentage. Blank gives null; text that isn't a number NaN.
 */
export function gstToBp(v: string): number | null {
  const s = v.trim().replace(/%$/, "").trim();
  if (s === "") return null;
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Number(s);
  const pct = n > 0 && n < 1 ? n * 100 : n;
  return Math.round(pct * 100);
}

/** Rupee cells: "₹1,250.50" → "1250.50". */
export const rupeesCell = (v: string) => v.replace(/[₹,\s]/g, "").replace(/^Rs\.?/i, "");

/** A stored value as a CSV cell: GST basis points → "18". */
export const bpToGst = (bp: number | null | undefined) => (bp == null ? "" : String(bp / 100));
