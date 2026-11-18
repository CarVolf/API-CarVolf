"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { createCustomer } from "@/features/customers/actions";
import { formatMobile } from "@/lib/validation";
import { searchOwners } from "./actions";
import type { OwnerOption } from "./schemas";

type Props = {
  value: OwnerOption | null;
  onChange: (owner: OwnerOption | null) => void;
  canCreateCustomer: boolean;
  error?: string;
  /** Hidden from results (the current owner when changing owner). */
  excludeId?: string;
};

/** Find an existing customer, or add one inline with just name and mobile. */
export function OwnerPicker({ value, onChange, canCreateCustomer, error, excludeId }: Props) {
  const [mode, setMode] = useState<"search" | "new">("search");

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-inner hairline border-ui-border-base bg-ui-bg-subtle px-3 py-2">
        <div className="min-w-0">
          <p className="truncate txt-compact-small-plus text-ui-fg-base">{value.name}</p>
          <p className="txt-compact-xsmall text-ui-fg-muted">
            <span className="font-mono">{value.code}</span> · <span className="txt-numeric">{formatMobile(value.phone)}</span>
          </p>
        </div>
        <Button type="button" size="small" variant="transparent" onClick={() => onChange(null)}>
          <X />
          Change
        </Button>
      </div>
    );
  }

  return mode === "search" ? (
    <OwnerSearch
      onPick={onChange}
      error={error}
      excludeId={excludeId}
      onNew={canCreateCustomer ? () => setMode("new") : undefined}
    />
  ) : (
    <NewOwner onCreated={onChange} onCancel={() => setMode("search")} />
  );
}

function OwnerSearch({ onPick, onNew, error, excludeId }: { onPick: (o: OwnerOption) => void; onNew?: () => void; error?: string; excludeId?: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<OwnerOption[] | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => {
      startTransition(async () => {
        const r = await searchOwners(term);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        setResults(r.data.filter((o) => o.id !== excludeId));
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q, excludeId]);

  const showResults = q.trim().length >= 2 && results !== null;

  return (
    <div className="flex flex-col gap-2">
      <FormField label="Owner" required error={error} help="Search by name, mobile number or customer code.">
        {(p) => (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ui-fg-icon" aria-hidden />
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
              />
            </div>
            {onNew && (
              <Button type="button" variant="secondary" onClick={onNew}>
                <UserPlus />
                New Customer
              </Button>
            )}
          </div>
        )}
      </FormField>
      {showResults && (
        <div className="rounded-inner hairline border-ui-border-base" aria-live="polite">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 txt-compact-small text-ui-fg-muted">
              {pending ? "Searching…" : onNew ? "No customer matches. Add them as a new customer." : "No customer matches."}
            </p>
          ) : (
            <ul className="max-h-64 overflow-y-auto">
              {results.map((o) => (
                <li key={o.id} className="hairline-b border-ui-border-base last:border-0">
                  <button
                    type="button"
                    onClick={() => onPick(o)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover focus-visible:outline-none"
                  >
                    <span className="truncate txt-compact-small-plus text-ui-fg-base">{o.name}</span>
                    <span className="shrink-0 txt-compact-xsmall text-ui-fg-muted">
                      <span className="font-mono">{o.code}</span> · <span className="txt-numeric">{formatMobile(o.phone)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function NewOwner({ onCreated, onCancel }: { onCreated: (o: OwnerOption) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [duplicates, setDuplicates] = useState<{ id: string; name: string; code: string }[] | null>(null);
  const [pending, startTransition] = useTransition();

  function create(allowDuplicatePhone = false) {
    startTransition(async () => {
      const r = await createCustomer({ name, phone, type: "individual", preferredChannel: "whatsapp", tags: "", allowDuplicatePhone });
      if (!r.ok) {
        setErrors({ name: r.fieldErrors?.name?.[0], phone: r.fieldErrors?.phone?.[0] });
        toast.error(r.message);
        return;
      }
      setErrors({});
      if ("duplicates" in r.data) {
        setDuplicates(r.data.duplicates);
        return;
      }
      toast.success(r.message);
      onCreated({ id: r.data.id, code: r.data.code, name: name.trim(), phone: normalisedPhone(phone) });
    });
  }

  return (
    <div
      className="flex flex-col gap-3 rounded-inner hairline border-ui-border-base p-3"
      onKeyDown={(e) => {
        // These inputs sit inside the vehicle form: Enter adds the customer, not the vehicle.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          create(false);
        }
      }}
    >
      <p className="txt-compact-small-plus text-ui-fg-base">New Customer</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Full Name" required error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
        </FormField>
        <FormField label="Mobile" required error={errors.phone} help="10 digits; +91 added automatically.">
          {(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98290 12345" />}
        </FormField>
      </div>
      {duplicates && (
        <div role="alert" className="flex flex-col gap-2 rounded-inner hairline border-ui-tag-orange-border bg-ui-tag-orange-bg p-3 txt-compact-small text-ui-tag-orange-text">
          <p className="flex items-center gap-2 txt-compact-small-plus">
            <AlertTriangle className="size-4" /> This mobile number is already used
          </p>
          <ul className="flex flex-col gap-1.5">
            {duplicates.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2">
                <Link href={`/customers/${d.id}`} className="underline underline-offset-2" target="_blank">
                  {d.name} · {d.code}
                </Link>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => onCreated({ id: d.id, name: d.name, code: d.code, phone: normalisedPhone(phone) })}
                >
                  Use This Customer
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" size="small" onClick={() => create(true)} disabled={pending}>
              Create Anyway
            </Button>
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="transparent" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={() => create(false)} disabled={pending}>
          {pending ? "Adding…" : "Add Customer"}
        </Button>
      </div>
    </div>
  );
}

/** Display-only copy of the server's E.164 normalisation, for the picked-owner card. */
function normalisedPhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return d.length === 10 ? `+91${d}` : raw;
}
