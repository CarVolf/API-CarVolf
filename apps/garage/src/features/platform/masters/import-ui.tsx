"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileUp, Upload } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Presence } from "@bms-carvolf/ui/presence";
import { formatNumber } from "@bms-carvolf/utils/format";
import { useIsSuperAdmin } from "../console-role";
import { previewImport, runImport } from "@bms-carvolf/core/features/platform/masters/import-actions";
import { IMPORT_LISTS, type MasterListKind } from "@bms-carvolf/core/features/platform/masters/import-columns";
import type { ImportReport } from "@bms-carvolf/core/features/platform/masters/import-engine";
import { IMPORT_REQUEST_LIMIT, IMPORT_ROW_LIMIT, parseCsv, trimGrid } from "@bms-carvolf/core/features/platform/masters/import-format";

/** Lists with a Super Admin template (.xlsx with dropdowns), and where it downloads from. */
const TEMPLATES: Partial<Record<MasterListKind, string>> = { inventory: "/admin/master/inventory/template" };

/** Files bigger than this are refused before reading (2,000 rows fit well under it). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** Error rows listed in the dialog; the rest are counted. */
const SHOWN_ERRORS = 100;

/** "Import" beside Add on a master list: upload a CSV or Excel file to add and update rows. */
export function ImportButton({ kind }: { kind: MasterListKind }) {
  const superAdmin = useIsSuperAdmin();
  const [open, setOpen] = useState(false);
  if (IMPORT_LISTS[kind].superAdmin && !superAdmin) return null;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Upload />
        Import
      </Button>
      <Presence open={open}>{(o) => <ImportDialog kind={kind} open={o} onClose={() => setOpen(false)} />}</Presence>
    </>
  );
}

type Loaded = { fileName: string; grid: string[][]; report: ImportReport };

/** A spreadsheet cell as text: dates as YYYY-MM-DD, true/false as Yes/No. */
function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

/** Read the chosen file in the browser: CSV (UTF-8) or the first sheet of an .xlsx workbook. */
async function readGrid(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    // Loaded only when an Excel file is picked, so it stays out of the page bundle.
    const { readSheet } = await import("read-excel-file/browser");
    const rows = await readSheet<string>(file, { parseNumber: (s) => s });
    return trimGrid(rows.map((r) => r.map(cellText)));
  }
  if (name.endsWith(".csv")) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error("This CSV isn't UTF-8. In Excel, save it as \"CSV UTF-8 (Comma delimited)\" and choose it again.");
    }
    return trimGrid(parseCsv(text));
  }
  throw new Error("Choose a .csv or .xlsx file. For .xls, save it as .xlsx in Excel first.");
}

function ImportDialog({ kind, open, onClose }: { kind: MasterListKind; open: boolean; onClose: () => void }) {
  const list = IMPORT_LISTS[kind];
  const template = useIsSuperAdmin() ? TEMPLATES[kind] : undefined;
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, startReading] = useTransition();
  const [importing, startImport] = useTransition();

  const choose = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoaded(null);
    startReading(async () => {
      try {
        if (file.size > MAX_FILE_BYTES) throw new Error(`Keep the file under 5 MB (about ${formatNumber(IMPORT_ROW_LIMIT)} rows). Split it and import each part.`);
        const grid = await readGrid(file);
        if (grid.length > IMPORT_ROW_LIMIT + 1) throw new Error(`The file has ${formatNumber(grid.length - 1)} rows. Import at most ${formatNumber(IMPORT_ROW_LIMIT)} at a time: split the file and import each part.`);
        if (new Blob([JSON.stringify(grid)]).size > IMPORT_REQUEST_LIMIT) throw new Error("This file has too much text to import at once. Split it into smaller files and import each part.");
        const r = await previewImport({ kind, fileName: file.name, grid });
        if (!r.ok) throw new Error(r.message);
        setLoaded({ fileName: file.name, grid, report: r.data });
      } catch (err) {
        setError(err instanceof Error ? err.message : "This file can't be read.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  };

  const report = loaded?.report;
  const blocked = !report || Boolean(report.fileError) || report.errors.length > 0;
  const changes = report ? report.added + report.updated : 0;

  const submit = () =>
    loaded &&
    startImport(async () => {
      const r = await runImport({ kind, fileName: loaded.fileName, grid: loaded.grid });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      if (!r.data.imported) {
        // Something changed since the preview: show the new report.
        setLoaded({ ...loaded, report: r.data.report });
        toast.error(r.message ?? "Nothing imported.");
        return;
      }
      toast.success(r.message ?? "Imported.");
      onClose();
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import {list.title}</DialogTitle>
          <DialogDescription>
            Upload a CSV or Excel (.xlsx) file with a header row. Rows that match by {list.matchOn.charAt(0).toLowerCase() + list.matchOn.slice(1)} update the master; the rest are added. Nothing is deleted or renamed.
          </DialogDescription>
        </DialogHeader>

        <input ref={input} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" tabIndex={-1} aria-label="Choose a file to import" onChange={(e) => choose(e.target.files?.[0])} />

        {!loaded ? (
          <div className="flex flex-col gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={reading} onClick={() => input.current?.click()}>
                <FileUp />
                {reading ? "Checking File…" : "Choose File"}
              </Button>
              <Button variant="ghost" asChild>
                <a href={`/admin/master/export/${kind}`} download>
                  <Download />
                  Download Current List
                </a>
              </Button>
              {template && (
                <Button variant="ghost" asChild>
                  <a href={template} download>
                    <FileSpreadsheet />
                    Download Template
                  </a>
                </Button>
              )}
            </div>
            {error && <p className="rounded-md border border-error/30 bg-error-subtle px-3 py-2 text-error-text">{error}</p>}
            <div>
              <p className="mb-1.5 font-medium">Columns</p>
              <ul className="flex flex-col gap-1 text-muted-foreground">
                {list.columns.map((c) => (
                  <li key={c.header}>
                    <span className="text-foreground">{c.header}</span>
                    {c.required ? " (can’t be blank)" : ""}
                    {c.hint ? `: ${c.hint}` : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-muted-foreground">
                The file needs every column, in any order. A blank cell clears that field on a row it updates. Start from Download Current List, edit it and import it back.
                {template ? " Or use Download Template: the same list as an Excel file whose Category, Brand and other fixed columns are dropdowns." : ""} At most {formatNumber(IMPORT_ROW_LIMIT)} rows per file.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-muted-foreground">
              {loaded.fileName} · {formatNumber(report!.rows)} {report!.rows === 1 ? "row" : "rows"}
            </p>
            {report!.fileError ? (
              <p className="rounded-md border border-error/30 bg-error-subtle px-3 py-2 text-error-text">{report!.fileError}</p>
            ) : (
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["New", report!.added],
                  ["Updated", report!.updated],
                  ["Unchanged", report!.unchanged],
                  ["Errors", report!.errors.length],
                ].map(([label, n]) => (
                  <div key={label} className="hairline rounded-control border-ui-border-base px-3 py-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className={`txt-numeric text-base font-medium ${label === "Errors" && Number(n) > 0 ? "text-error-text" : ""}`}>{formatNumber(Number(n))}</dd>
                  </div>
                ))}
              </dl>
            )}
            {report!.notes.length > 0 && (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
                {report!.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
            {report!.errors.length > 0 && (
              <div className="max-h-72 overflow-auto rounded-control border border-ui-border-base">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-background text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-right font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Column</th>
                      <th className="px-3 py-2 font-medium">Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report!.errors.slice(0, SHOWN_ERRORS).map((e, i) => (
                      <tr key={i} className="border-t border-ui-border-base">
                        <td className="txt-numeric px-3 py-2 text-right">{e.row}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{e.column ?? "—"}</td>
                        <td className="px-3 py-2">{e.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {report!.errors.length > SHOWN_ERRORS && (
                  <p className="border-t border-ui-border-base px-3 py-2 text-muted-foreground">And {formatNumber(report!.errors.length - SHOWN_ERRORS)} more. Fix these and check the file again.</p>
                )}
              </div>
            )}
            {report!.errors.length > 0 && <p className="text-muted-foreground">Nothing is imported until every row is fixed. Fix the file and choose it again.</p>}
          </div>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          {loaded && (
            <Button variant="outline" disabled={reading || importing} onClick={() => input.current?.click()}>
              Choose Another File
            </Button>
          )}
          {loaded && (
            <Button disabled={blocked || changes === 0 || importing} onClick={submit}>
              {importing ? "Importing…" : changes === 0 && !blocked ? "Nothing to Change" : `Import ${formatNumber(changes)} ${changes === 1 ? "Row" : "Rows"}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
