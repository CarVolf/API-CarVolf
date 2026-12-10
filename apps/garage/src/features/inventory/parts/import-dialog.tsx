"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { markerColor } from "@bms-carvolf/core/config/status";
import { formatPricePaise } from "@bms-carvolf/utils/format";
import { unitName } from "@bms-carvolf/core/lib/quantity";
import { importAllInventoryItems, importInventoryItems, searchInventoryMaster, type MasterItemOption } from "@bms-carvolf/core/features/inventory/parts/import-actions";

const STATE_LABEL: Record<Exclude<MasterItemOption["state"], "available">, string> = {
  imported: "In Catalogue",
  number_taken: "Part Number in Use",
};

/** Pick items from the CarVolf Inventory Master and copy them into this garage's catalogue. */
export function ImportFromMasterDialog({ open, onOpenChange, branchName }: { open: boolean; onOpenChange: (open: boolean) => void; branchName: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<MasterItemOption[] | null>(null);
  const [more, setMore] = useState(false);
  const [importable, setImportable] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [searching, startSearch] = useTransition();
  const [importing, startImport] = useTransition();

  useEffect(() => {
    const t = setTimeout(
      () =>
        startSearch(async () => {
          const r = await searchInventoryMaster(q);
          if (!r.ok) {
            setError(r.message);
            return;
          }
          setError(null);
          setItems(r.data.items);
          setMore(r.data.more);
          setImportable(r.data.importable);
        }),
      q ? 250 : 0,
    );
    return () => clearTimeout(t);
  }, [q]);

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = (all = false) =>
    startImport(async () => {
      const r = all ? await importAllInventoryItems() : await importInventoryItems([...picked]);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      onOpenChange(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import from CarVolf Catalogue</DialogTitle>
          <DialogDescription>
            Imported parts become yours: set your own price, rack and stock afterwards. Stock starts at zero in {branchName}.
          </DialogDescription>
        </DialogHeader>
        <form
          method="post"
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (picked.size) submit();
          }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Part number, name, brand or category"
              aria-label="Search the CarVolf catalogue"
              className="pl-9"
              autoComplete="off"
            />
          </div>
          <div className="max-h-96 overflow-y-auto rounded-md border border-border" aria-busy={searching}>
            {error ? (
              <p className="px-3.5 py-6 text-sm text-error-text">{error}</p>
            ) : items === null ? (
              <p className="px-3.5 py-6 text-sm text-muted-foreground">Loading the catalogue…</p>
            ) : items.length === 0 ? (
              <p className="px-3.5 py-6 text-sm text-muted-foreground">
                {q ? "No catalogue items match. Try another part number or name." : "The CarVolf catalogue has no items yet. Add the part yourself with Add Part."}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((i) => {
                  const disabled = i.state !== "available";
                  const price = i.sellingPrice ?? i.mrp;
                  return (
                    <li key={i.id}>
                      <label className={`flex items-center gap-3 px-3.5 py-2.5 ${disabled ? "opacity-60" : "cursor-pointer hover:bg-muted/50"}`}>
                        <Checkbox
                          checked={picked.has(i.id)}
                          disabled={disabled}
                          onCheckedChange={(v) => toggle(i.id, Boolean(v))}
                          aria-label={`Import ${i.name}`}
                        />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium text-foreground">{i.name}</span>
                          <span className="truncate text-sm text-muted-foreground">
                            <span className="font-mono">{i.partNumber}</span>
                            {[i.brand, i.category, unitName(i.unit), i.isUniversal ? "Universal" : null].filter(Boolean).map((s) => ` · ${s}`)}
                          </span>
                        </span>
                        {disabled ? (
                          <StatusBadge tone={markerColor}>{STATE_LABEL[i.state as keyof typeof STATE_LABEL]}</StatusBadge>
                        ) : (
                          <span className="txt-numeric text-sm text-muted-foreground">{price == null ? "No price" : formatPricePaise(price)}</span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {more && <p className="text-sm text-muted-foreground">Showing the first 50 matches. Search to narrow the list.</p>}
          <DialogFooter className="sm:justify-between">
            {importable > 0 ? (
              <Button type="button" variant="outline" disabled={importing} onClick={() => submit(true)}>
                Import All {importable.toLocaleString("en-IN")} {importable === 1 ? "Part" : "Parts"}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!picked.size || importing}>
              {importing ? "Importing…" : picked.size ? `Import ${picked.size} ${picked.size === 1 ? "Part" : "Parts"}` : "Import Parts"}
            </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
