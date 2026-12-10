"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { PREFIX_PATTERN } from "@bms-carvolf/core/lib/numbering";
import { saveNumberingSeries } from "@bms-carvolf/core/features/settings/numbering-actions";
import type { NumberingRow } from "@bms-carvolf/core/features/settings/numbering";

/**
 * Settings → Numbering for a CarVolf Super Admin (support mode): each series' prefix and the
 * next number it will issue. Garage users never see this table.
 */
export function NumberingForm({ rows, garageCode }: { rows: NumberingRow[]; garageCode: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table label="Document numbering">
        <TableHeader>
          <TableRow>
            <TableHead>Document</TableHead>
            <TableHead>Prefix</TableHead>
            <TableHead>Next Number</TableHead>
            <TableHead>Next Issued</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <SeriesRow key={r.kind} row={r} garageCode={garageCode} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function SeriesRow({ row, garageCode }: { row: NumberingRow; garageCode: string }) {
  const [prefix, setPrefix] = useState(row.prefix ?? "");
  const [next, setNext] = useState(String(row.next));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();
  const job = row.prefix === null;
  const n = Number(next);
  const preview = Number.isInteger(n) && n > 0 ? `${job ? `${garageCode}_` : `${prefix || "?"}-`}${String(n).padStart(4, "0")}` : "—";
  const dirty = (!job && prefix !== row.prefix) || next !== String(row.next);

  function save() {
    startTransition(async () => {
      const r = await saveNumberingSeries({ kind: row.kind, prefix: job ? undefined : prefix, next });
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        toast.error(r.message);
        return;
      }
      setErrors({});
      toast.success(r.message);
    });
  }

  return (
    <TableRow>
      <TableCell className="font-medium">{row.label}</TableCell>
      <TableCell>
        {job ? (
          <span className="font-mono text-muted-foreground">{garageCode}_</span>
        ) : (
          <div className="flex flex-col gap-1">
            <Input
              aria-label={`${row.label} prefix`}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
              maxLength={6}
              className="w-24 font-mono uppercase"
              aria-invalid={errors.prefix || (prefix && !PREFIX_PATTERN.test(prefix)) ? true : undefined}
            />
            {errors.prefix && <span className="text-xs text-destructive">{errors.prefix[0]}</span>}
          </div>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-col gap-1">
          <Input aria-label={`${row.label} next number`} value={next} onChange={(e) => setNext(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="w-28 tabular-nums" aria-invalid={errors.next ? true : undefined} />
          {errors.next && <span className="max-w-64 text-xs text-destructive">{errors.next[0]}</span>}
        </div>
      </TableCell>
      <TableCell className="font-mono whitespace-nowrap">{preview}</TableCell>
      <TableCell className="text-right">
        <Button type="button" size="sm" variant="outline" disabled={!dirty || pending} onClick={save}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </TableCell>
    </TableRow>
  );
}
