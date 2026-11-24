"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Package, Pencil, Plus, X } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { ComboboxInput } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PresenceFor } from "@/components/ui/presence-for";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { saveServiceParts } from "./actions";
import type { ServicePartOption, ServicePartsRow } from "./queries";

const qty = (q: string) => q.replace(/\.?0+$/, "") || "0";

/**
 * Settings → Service Parts. Each service lists the part types CarVolf's Service Master gives it
 * (the garage picks its exact stock part, or leaves it to pick automatically) and the garage's
 * own extra parts. A job card adds these parts with the service.
 */
export function ServicePartsTab({ services, parts, canEdit }: { services: ServicePartsRow[]; parts: ServicePartOption[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<ServicePartsRow | null>(null);
  const partById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);

  if (services.length === 0) {
    return (
      <Card>
        <EmptyState icon={Package} title="No services yet" description="Services from your CarVolf plan appear here with the parts they use." />
      </Card>
    );
  }

  return (
    <Card className="gap-0 py-0">
      <p className="px-6 pt-5 pb-3 text-sm text-muted-foreground">
        Parts added to a job card with each service. &ldquo;Picked automatically&rdquo; uses a part of that type with stock at the branch.
      </p>
      <Table label="Service parts">
        <TableHeader>
          <TableRow className="border-t">
            <TableHead>Service</TableHead>
            <TableHead>Parts on the Job Card</TableHead>
            {canEdit && (
              <TableHead className="w-28">
                <span className="sr-only">Actions</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {services.map((s) => {
            const auto = s.types.filter((t) => !s.rows.some((r) => r.masterPartId === t.id));
            const items = [
              ...s.rows.map((r) => `${partById.get(r.partId)?.name ?? "Removed part"} × ${qty(r.quantity)}`),
              ...auto.map((t) => `${t.typeName} × ${qty(t.quantity)} (picked automatically)`),
            ];
            return (
              <TableRow key={s.id}>
                <TableCell>
                  <span className="block text-sm font-medium">{s.name}</span>
                  {s.category && <span className="block text-xs text-muted-foreground">{s.category}</span>}
                </TableCell>
                <TableCell className="text-sm">{items.length ? items.join(", ") : <span className="text-muted-foreground">No parts</span>}</TableCell>
                {canEdit && (
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                      <Pencil />
                      Edit Parts
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <PresenceFor value={editing}>{(row, o) => <PartsDialog service={row} parts={parts} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
    </Card>
  );
}

type Row = { key: string; partId: string; quantity: string; masterPartId: string | null };

function PartsDialog({ service, parts, open, onClose }: { service: ServicePartsRow; parts: ServicePartOption[]; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>(() => [
    ...service.types.map((t) => {
      const saved = service.rows.find((r) => r.masterPartId === t.id);
      return { key: t.id, partId: saved?.partId ?? "", quantity: qty(saved?.quantity ?? t.quantity), masterPartId: t.id };
    }),
    ...service.rows.filter((r) => !r.masterPartId).map((r, i) => ({ key: `own-${i}`, partId: r.partId, quantity: qty(r.quantity), masterPartId: null })),
  ]);
  const allOptions = useMemo(() => parts.map((p) => ({ value: p.id, label: p.name, group: p.category || "Other Parts", sub: p.partNumber })), [parts]);
  const set = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function save() {
    startTransition(async () => {
      const r = await saveServiceParts(service.id, { rows: rows.map(({ partId, quantity, masterPartId }) => ({ partId, quantity, masterPartId })) });
      if (!r.ok) {
        setError(Object.values(r.fieldErrors ?? {})[0]?.[0] ?? r.message);
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  const typeRows = rows.filter((r) => r.masterPartId);
  const ownRows = rows.filter((r) => !r.masterPartId);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Parts for {service.name}</DialogTitle>
          <DialogDescription>Added to the job card with the service. Stock is reserved then, and the parts can still be changed on the job card.</DialogDescription>
        </DialogHeader>
        <form
          id="service-parts-form"
          method="post"
          noValidate
          className="flex max-h-[60vh] flex-col gap-5 overflow-y-auto"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {typeRows.length > 0 && (
            <section className="flex flex-col gap-3">
              <h3 className="text-sm font-medium">From CarVolf&apos;s Service Master</h3>
              {typeRows.map((r) => {
                const t = service.types.find((x) => x.id === r.masterPartId)!;
                const options = [{ value: "", label: "Pick automatically (in stock first)" }, ...allOptions.filter((o) => parts.find((p) => p.id === o.value)?.categoryId === t.categoryId)];
                return (
                  <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_6rem] items-end gap-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`part-${r.key}`}>{t.typeName}</Label>
                      <ComboboxInput id={`part-${r.key}`} value={r.partId} onChange={(v) => set(r.key, { partId: v })} options={options} placeholder="Pick automatically" emptyText={`No ${t.typeName} in your inventory.`} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`qty-${r.key}`}>Quantity</Label>
                      <Input id={`qty-${r.key}`} value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} inputMode="decimal" className="tabular-nums" />
                    </div>
                  </div>
                );
              })}
            </section>
          )}
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Your Own Parts</h3>
            {ownRows.length === 0 && <p className="text-sm text-muted-foreground">None. Add parts this garage always uses for {service.name}.</p>}
            {ownRows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-2">
                <ComboboxInput aria-label={`Own part ${i + 1}`} value={r.partId} onChange={(v) => set(r.key, { partId: v })} options={allOptions} placeholder="Search by part name or number" emptyText="No part with that name or number." />
                <Input aria-label={`Quantity ${i + 1}`} value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} inputMode="decimal" className="tabular-nums" />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove own part ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                  <X />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={parts.length === 0}
              onClick={() => setRows((rs) => [...rs, { key: `own-${Date.now()}`, partId: "", quantity: "1", masterPartId: null }])}
            >
              <Plus />
              Add Part
            </Button>
          </section>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button type="submit" form="service-parts-form" disabled={pending}>
            {pending ? "Saving…" : "Save Parts"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
