"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PAYMENT_STATES } from "@bms-carvolf/core/features/completed/schemas";

/** Year (default this year, or All Years), technician and payment status, all in the URL. */
export function CompletedFilters({
  years,
  currentYear,
  technicians,
}: {
  years: number[];
  currentYear: number;
  technicians: { value: string; label: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const year = params.get("year") ?? String(currentYear);

  return (
    <>
      <div className="w-24">
        <SelectInput
          aria-label="Year"
          value={year}
          options={[...years.map((y) => ({ value: String(y), label: String(y) })), { value: "all", label: "All Years" }]}
          onChange={(value) => {
            const next = new URLSearchParams(params);
            if (value === String(currentYear)) next.delete("year");
            else next.set("year", value);
            next.delete("page");
            router.replace(`${pathname}?${next.toString()}`, { scroll: false });
          }}
        />
      </div>
      {technicians.length > 0 && <UrlSelectFilter param="technician" label="Technician" options={technicians} className="w-40" />}
      <UrlSelectFilter param="payment" label="Payment" options={PAYMENT_STATES.map((s) => ({ value: s.value, label: s.label }))} className="w-36" />
    </>
  );
}
