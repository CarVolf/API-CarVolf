"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Debounced search box bound to ?q=. Extra filters go in `children`. With `title`, the card's
 * heading sits on the left and the search and filters face it on the right.
 */
export function TableToolbar({ placeholder = "Search…", title, children }: { placeholder?: string; title?: string; children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get("q") ?? "");

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (value === current) return;
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (value) next.set("q", value);
      else next.delete("q");
      next.delete("page");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [value, params, pathname, router]);

  const search = (
    <div className="relative w-full max-w-xs">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label="Search" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
  if (title) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="text-base font-medium text-foreground">{title}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          {search}
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 p-4">
      {search}
      {children}
    </div>
  );
}
