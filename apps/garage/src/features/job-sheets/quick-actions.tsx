"use client";

import { useMemo, useState } from "react";
import { Hammer, Package, Wrench } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import { ComboboxInput, SelectInput } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useKept } from "@/components/ui/presence-for";
import { fieldErrorsFrom } from "@/lib/action";
import { formatDuration, formatPricePaise } from "@/lib/format";
import { formatQty, toMilli } from "@/lib/quantity";
import { addLine } from "./actions";
import { addLineSchema, GST_RATES, paiseToInput } from "./schemas";
import { useSheetAction } from "./sheet-actions";

export type CatalogueService = { id: string; name: string; category: string | null; price: number; priceIncludesTax: boolean; taxRate: number; minutes: number };
export type CataloguePart = { id: string; partNumber: string; name: string; category: string | null; brand: string | null; unit: string; sellingPrice: number; taxRate: number; available: string };

type Mode = "service" | "part" | "labour";
const TITLES: Record<Mode, string> = { service: "Add Service", part: "Add Part", labour: "Add Labour" };
const GST_OPTIONS = GST_RATES.map((r) => ({ value: String(r), label: `${r / 100}% GST` }));

/** Catalogue price before tax: a tax-inclusive service price is split back to the taxable amount. */
function exTax(s: CatalogueService) {
  return s.priceIncludesTax ? Math.round((s.price * 10_000) / (10_000 + s.taxRate)) : s.price;
}

const safeMilli = (v: string) => {
  try {
    return toMilli(v);
  } catch {
    return null;
  }
};

/** Quick Actions: add a service from the catalogue, a part from inventory (with stock), or labour. */
export function QuickActions({ woId, services, parts }: { woId: string; services: CatalogueService[]; parts: CataloguePart[] }) {
  const [mode, setMode] = useState<Mode | null>(null);
  // Keep the form in the sheet while it slides out after `mode` is cleared.
  const shownMode = useKept(mode);
  return (
    <>
      <div className="flex flex-col gap-2">
        <Button variant="outline" size="lg" className="justify-start" onClick={() => setMode("service")}>
          <Wrench />
          Add Service
        </Button>
        <Button variant="outline" size="lg" className="justify-start" onClick={() => setMode("part")}>
          <Package />
          Add Part
        </Button>
        <Button variant="outline" size="lg" className="justify-start" onClick={() => setMode("labour")}>
          <Hammer />
          Add Labour
        </Button>
      </div>
      <Sheet open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <SheetContent className="gap-0 p-6">
          {shownMode && <AddLineForm key={shownMode} mode={shownMode} woId={woId} services={services} parts={parts} onDone={() => setMode(null)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function AddLineForm({ mode, woId, services, parts, onDone }: { mode: Mode; woId: string; services: CatalogueService[]; parts: CataloguePart[]; onDone: () => void }) {
  const { pending, run } = useSheetAction();
  const [itemId, setItemId] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [discount, setDiscount] = useState("");
  const [taxRate, setTaxRate] = useState("1800");
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const serviceOptions = useMemo(
    () => services.map((s) => ({ value: s.id, label: s.name, group: s.category || "Other Services", sub: [formatPricePaise(s.price), s.minutes ? formatDuration(s.minutes) : null].filter(Boolean).join(" · ") })),
    [services],
  );
  const partOptions = useMemo(
    () => parts.map((p) => ({ value: p.id, label: p.name, group: p.category || "Other Parts", sub: [p.partNumber, p.brand, formatPricePaise(p.sellingPrice), `${formatQty(p.available, p.unit)} available`].filter(Boolean).join(" · ") })),
    [parts],
  );
  const selectedPart = mode === "part" ? parts.find((p) => p.id === itemId) : undefined;
  const wanted = safeMilli(quantity);
  const shortBy = selectedPart && wanted != null ? wanted - Math.max(safeMilli(selectedPart.available) ?? 0, 0) : 0;

  function pick(id: string) {
    setItemId(id);
    if (mode === "service") {
      const s = services.find((x) => x.id === id);
      if (s) setUnitPrice(paiseToInput(exTax(s)));
    } else if (mode === "part") {
      const p = parts.find((x) => x.id === id);
      if (p) setUnitPrice(paiseToInput(p.sellingPrice));
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input =
      mode === "service"
        ? { kind: "service" as const, garageServiceId: itemId, quantity, unitPrice, discount }
        : mode === "part"
          ? { kind: "part" as const, partId: itemId, quantity, unitPrice, discount }
          : { kind: "labour" as const, description, quantity, unitPrice, discount, taxRate };
    const parsed = addLineSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrorsFrom(parsed.error));
      return;
    }
    setErrors({});
    run(async () => {
      const r = await addLine(woId, input);
      if (!r.ok && r.fieldErrors) setErrors(r.fieldErrors);
      return r;
    }, onDone);
  }

  const err = (k: string) => errors[k]?.[0];
  return (
    <>
      <SheetHeader className="p-0 pb-6">
        <SheetTitle>{TITLES[mode]}</SheetTitle>
        <SheetDescription>
          {mode === "part" ? "Stock is reserved for this job card now and issued at Work Complete." : mode === "service" ? "Adds the service and a task for it." : "Adds a labour line and a task for it."}
        </SheetDescription>
      </SheetHeader>
      <form id="add-line-form" method="post" noValidate onSubmit={submit} className="flex flex-1 flex-col gap-5 overflow-y-auto">
        {mode === "service" && (
          <FormField label="Service" required error={err("garageServiceId")}>
            {(p) => <ComboboxInput {...p} value={itemId} onChange={pick} options={serviceOptions} placeholder="Search the service catalogue" emptyText="No service with that name." />}
          </FormField>
        )}
        {mode === "part" && (
          <FormField label="Part" required error={err("partId")}>
            {(p) => <ComboboxInput {...p} value={itemId} onChange={pick} options={partOptions} placeholder="Search by part name or number" emptyText="No part with that name or number." />}
          </FormField>
        )}
        {mode === "labour" && (
          <FormField label="Description" required error={err("description")}>
            {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Suspension bush replacement" />}
          </FormField>
        )}
        <div className="grid grid-cols-2 gap-4">
          <FormField label={mode === "labour" ? "Hours" : "Quantity"} required error={err("quantity")} help={selectedPart ? `Unit: ${selectedPart.unit}` : undefined}>
            {(p) => <Input {...p} value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="decimal" className="tabular-nums" />}
          </FormField>
          <FormField label={mode === "labour" ? "Rate per Hour (₹)" : "Unit Price (₹)"} required error={err("unitPrice")} help="Before GST">
            {(p) => <Input {...p} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} inputMode="decimal" className="tabular-nums" />}
          </FormField>
          <FormField label="Discount (₹)" error={err("discount")} help="On the whole line">
            {(p) => <Input {...p} value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" className="tabular-nums" placeholder="0" />}
          </FormField>
          {mode === "labour" && (
            <FormField label="GST" required error={err("taxRate")}>
              {(p) => <SelectInput {...p} value={taxRate} onChange={setTaxRate} options={GST_OPTIONS} />}
            </FormField>
          )}
        </div>
        {selectedPart && shortBy > 0 && (
          <p className="rounded-md bg-background px-3 py-2 text-sm text-muted-foreground">
            Only {formatQty(selectedPart.available, selectedPart.unit)} available at this branch. The rest will be pending; raise a PO from the parts list.
          </p>
        )}
      </form>
      <SheetFooter className="flex-row justify-end gap-2 p-0 pt-6">
        <Button variant="ghost" type="button" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" form="add-line-form" disabled={pending}>
          {pending ? "Adding…" : TITLES[mode]}
        </Button>
      </SheetFooter>
    </>
  );
}
