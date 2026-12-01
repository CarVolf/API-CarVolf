"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DatePickerInput } from "@/components/forms/fields";

/** From / To dates bound to ?from=&to= (YYYY-MM-DD). Resets pagination on change. */
export function DateRangeFilter({ label = "Date" }: { label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (key: "from" | "to") => (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`${label} range`}>
      <div className="w-40">
        <DatePickerInput aria-label={`${label} from`} value={params.get("from")} onChange={set("from")} placeholder="From" fromYear={2020} />
      </div>
      <div className="w-40">
        <DatePickerInput aria-label={`${label} to`} value={params.get("to")} onChange={set("to")} placeholder="To" fromYear={2020} />
      </div>
    </div>
  );
}
