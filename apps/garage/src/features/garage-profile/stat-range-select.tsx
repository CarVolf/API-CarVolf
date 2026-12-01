"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";

/** Garage Stats period: kept in ?range= so a reload shows the same numbers. */
export function StatRangeSelect({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <SelectInput
      aria-label="Stats period"
      value={value}
      options={options}
      className="w-40"
      onChange={(v) => {
        const next = new URLSearchParams(params);
        next.set("range", v);
        router.replace(`${pathname}?${next}`, { scroll: false });
      }}
    />
  );
}
