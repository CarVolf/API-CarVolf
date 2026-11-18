import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { formatDuration, formatINR } from "@/lib/format";
import { formatQty } from "@/lib/quantity";
import { CHARGE_KIND_LABELS, lineGross } from "./schemas";
import type { EstimateLineRow } from "./queries";

const SECTIONS = [
  { key: "services", title: "Services", match: (k: string) => k === "service" },
  { key: "parts", title: "Parts", match: (k: string) => k === "part" },
  { key: "charges", title: "Labour and Other Charges", match: (k: string) => k === "labour" || k === "other" },
] as const;

/** Read-only line tables for the detail page: one block per section, amounts before discount and tax. */
export function EstimateLines({ lines, withGst }: { lines: EstimateLineRow[]; withGst: boolean }) {
  return (
    <>
      {SECTIONS.map((s) => {
        const rows = lines.filter((l) => s.match(l.kind));
        if (rows.length === 0) return null;
        const sum = rows.reduce((t, l) => t + lineGross(l), 0);
        return (
          <section key={s.key} className="hairline-t border-ui-border-base first:border-t-0">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="txt-compact-medium-plus text-ui-fg-base">
                {s.title} <span className="txt-compact-small text-ui-fg-muted">({rows.length})</span>
              </h2>
              <span className="txt-compact-small txt-numeric text-ui-fg-subtle">{formatINR(sum / 100)}</span>
            </div>
            <Table label={s.title}>
                <TableHeader>
                  <TableRow className="hairline-t">
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">{s.key === "parts" ? "Qty" : s.key === "services" ? "Time" : "Type"}</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    {withGst && <TableHead className="text-right">GST</TableHead>}
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <div className="txt-compact-small-plus">{l.description}</div>
                        <div className="txt-compact-xsmall text-ui-fg-muted">
                          {l.partNumber && <span className="font-mono">{l.partNumber}</span>}
                          {l.partNumber && l.hsnSac ? " · " : ""}
                          {l.hsnSac && `${l.kind === "part" ? "HSN" : "SAC"} ${l.hsnSac}`}
                          {!l.partNumber && !l.hsnSac && l.kind === "service" && !l.garageServiceId ? "Custom service" : ""}
                        </div>
                      </TableCell>
                      <TableCell className="text-right txt-numeric whitespace-nowrap">
                        {s.key === "parts"
                          ? formatQty(l.quantity, l.unit)
                          : s.key === "services"
                            ? l.minutes
                              ? formatDuration(l.minutes)
                              : "—"
                            : CHARGE_KIND_LABELS[l.kind as "labour" | "other"]}
                      </TableCell>
                      <TableCell className="text-right txt-numeric whitespace-nowrap">{formatINR(l.unitPrice / 100)}</TableCell>
                      {withGst && <TableCell className="text-right txt-numeric">{formatRateBp(l.taxRate)}</TableCell>}
                      <TableCell className="text-right txt-numeric whitespace-nowrap">{formatINR(lineGross(l) / 100)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
            </Table>
          </section>
        );
      })}
    </>
  );
}
