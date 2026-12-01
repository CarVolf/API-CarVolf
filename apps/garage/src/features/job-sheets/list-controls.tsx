"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";

/**
 * Engineer filter. Unlike UrlSelectFilter, "All Engineers" is an explicit value (engineer=all)
 * so a person who defaults to My Jobs can still see everyone's sheets.
 */
export function EngineerFilter({ value, options, showMine }: { value: string; options: { value: string; label: string }[]; showMine: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="w-52">
      <SelectInput
        aria-label="Engineer"
        value={value}
        options={[
          { value: "all", label: "Engineer: All" },
          ...(showMine ? [{ value: "me", label: "My Jobs" }] : []),
          { value: "none", label: "Not Assigned" },
          ...options,
        ]}
        onChange={(v) => {
          const next = new URLSearchParams(params);
          next.set("engineer", v || "all");
          next.delete("page");
          router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        }}
      />
    </div>
  );
}
