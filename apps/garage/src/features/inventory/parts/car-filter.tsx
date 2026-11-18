"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";

const ALL = "__all";

/** Make → model filter bound to ?make=&model=. Changing the make clears the model. */
export function CarFilter({ makes, models }: { makes: { id: string; name: string }[]; models: { id: string; makeId: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const make = params.get("make") ?? "";
  const model = params.get("model") ?? "";
  const makeOptions = useMemo(() => [{ value: ALL, label: "Car: All" }, ...makes.map((m) => ({ value: m.id, label: m.name }))], [makes]);
  const modelOptions = useMemo(
    () => [{ value: ALL, label: "Model: All" }, ...models.filter((m) => m.makeId === make).map((m) => ({ value: m.id, label: m.name }))],
    [models, make],
  );

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v && v !== ALL) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <>
      <div className="w-48">
        <SelectInput aria-label="Car make" value={make || ALL} options={makeOptions} onChange={(v) => update({ make: v, model: null })} />
      </div>
      {make && (
        <div className="w-48">
          <SelectInput
            aria-label="Car model"
            value={modelOptions.some((o) => o.value === model) ? model : ALL}
            options={modelOptions}
            onChange={(v) => update({ model: v })}
          />
        </div>
      )}
    </>
  );
}
