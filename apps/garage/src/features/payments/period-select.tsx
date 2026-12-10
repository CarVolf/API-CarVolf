"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";
import { PERIOD_LABELS, PERIODS, type Period } from "@bms-carvolf/core/features/payments/periods";

/** Collections period bound to ?period= (This Month when absent). */
export function PeriodSelect({ value }: { value: Period }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="w-52">
      <SelectInput
        aria-label="Period"
        value={value}
        options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
        onChange={(v) => {
          const next = new URLSearchParams(params);
          if (v && v !== "month") next.set("period", v);
          else next.delete("period");
          router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        }}
      />
    </div>
  );
}
