type Cell = string | number | null | undefined;

/**
 * One RFC 4180 cell. Text that a spreadsheet would run as a formula (even after leading spaces)
 * is prefixed with ',
 * but numbers stay numbers, including negative ones passed as strings ("-12.50").
 */
export function csvCell(v: Cell): string {
  let s = v == null ? "" : String(v);
  // Leading spaces don't stop some spreadsheet apps from running " =cmd|…" as a formula.
  if (/^[\t\r]|^\s*[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV with CRLF line endings. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Paise → "1234.50" (no symbol or grouping, so spreadsheets read it as a number). */
export const paiseToCsv = (paise: number) => (paise / 100).toFixed(2);
