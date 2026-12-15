"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Search, X } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import type { OwnerOption } from "@bms-carvolf/core/features/vehicles/schemas";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { Presence } from "@bms-carvolf/ui/presence";
import { CustomerVehicleSheet } from "@/features/customers/customer-vehicle-shells";
import { getBillingCustomer, searchBillingCustomers } from "@bms-carvolf/core/features/invoices/actions";
import type { BillingCustomer } from "@bms-carvolf/core/features/invoices/queries";

/**
 * Counter-sale customer: search by name, mobile or code, then load the customer's GSTIN,
 * state and vehicles.
 */
export function CustomerPicker({
  value,
  onChange,
  error,
  canCreateCustomer,
}: {
  value: BillingCustomer | null;
  onChange: (c: BillingCustomer | null) => void;
  error?: string;
  canCreateCustomer: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<OwnerOption[] | null>(null);
  const [searching, startSearch] = useTransition();
  const [loading, startLoad] = useTransition();
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => {
      startSearch(async () => {
        const r = await searchBillingCustomers(term);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        setResults(r.data);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  function pick(o: OwnerOption) {
    startLoad(async () => {
      const r = await getBillingCustomer(o.id);
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      setQ("");
      setResults(null);
      onChange(r.data);
    });
  }

  if (value) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-foreground">Customer</span>
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{value.name}</p>
            <p className="text-xs text-muted-foreground">
              <span className="font-mono">{value.code}</span> · <span className="tabular-nums">{formatMobile(value.phone)}</span>
            </p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            <X />
            Change
          </Button>
        </div>
      </div>
    );
  }

  const showResults = q.trim().length >= 2 && results !== null;
  return (
    <div className="flex flex-col gap-2">
      <FormField label="Customer" required error={error} help="Search by name, mobile number or customer code.">
        {(p) => (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              {...p}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Rakesh Sharma or 98290 12345"
              autoComplete="off"
              className="pl-9"
              disabled={loading}
            />
          </div>
        )}
      </FormField>
      {showResults && (
        <div className="rounded-md border border-border" aria-live="polite">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              {searching ? (
                "Searching…"
              ) : canCreateCustomer ? (
                <>
                  No customer matches.{" "}
                  <button type="button" onClick={() => setAdding(true)} className="text-primary hover:underline">
                    Add Customer &amp; Vehicle
                  </button>
                </>
              ) : (
                "No customer matches."
              )}
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {results.map((o) => (
                <li key={o.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => pick(o)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                  >
                    <span className="truncate text-sm font-medium text-foreground">{o.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      <span className="font-mono">{o.code}</span> · <span className="tabular-nums">{formatMobile(o.phone)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {canCreateCustomer && (
        <div>
          <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}>
            Add Customer &amp; Vehicle
          </Button>
        </div>
      )}
      {/* The same form used everywhere; the new customer is picked as soon as it's saved. */}
      <Presence open={adding}>
        {(o) => (
          <CustomerVehicleSheet
            open={o}
            onOpenChange={setAdding}
            canCreateCustomer={canCreateCustomer}
            onSaved={(r) => pick({ id: r.customerId, name: r.customerName, code: r.customerCode, phone: r.customerPhone })}
          />
        )}
      </Presence>
    </div>
  );
}
