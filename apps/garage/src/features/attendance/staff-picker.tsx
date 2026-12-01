"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ComboboxInput } from "@/components/forms/fields";

/** Chooses whose calendar to show (?staff=), keeping the month. */
export function StaffPicker({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="w-72 max-w-full">
      <ComboboxInput
        aria-label="Staff member"
        value={value}
        options={options}
        onChange={(v) => {
          if (!v) return;
          const next = new URLSearchParams(params);
          next.set("staff", v);
          router.push(`${pathname}?${next.toString()}`);
        }}
      />
    </div>
  );
}
