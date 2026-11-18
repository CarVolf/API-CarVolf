"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";

/** A filter bound to one query param (?type=fleet). Resets pagination on change. */
export function UrlSelectFilter({ param, label, options }: { param: string; label: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const ALL = "__all";
  return (
    <div className="w-48">
      <SelectInput
        aria-label={label}
        value={params.get(param) ?? ALL}
        options={[{ value: ALL, label: `${label}: All` }, ...options]}
        onChange={(value) => {
          const next = new URLSearchParams(params);
          if (value && value !== ALL) next.set(param, value);
          else next.delete(param);
          next.delete("page");
          router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        }}
      />
    </div>
  );
}
