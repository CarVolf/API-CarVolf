"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActiveBranch } from "@/server/actions/context";

/** Branch switcher (sidebar header, or a light surface). A single branch shows as a plain label. */
export function BranchSwitcher({
  branches,
  activeId,
  tone = "surface",
}: {
  branches: { id: string; name: string }[];
  activeId: string;
  tone?: "surface" | "sidebar";
}) {
  const sidebar = tone === "sidebar";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (branches.length < 2) {
    return (
      <span className={sidebar ? "flex min-w-0 items-center gap-1.5 txt-compact-small text-ui-sidebar-fg" : "hidden items-center gap-1.5 txt-compact-small text-ui-fg-subtle sm:flex"}>
        <MapPin className={sidebar ? "size-4 shrink-0 text-ui-sidebar-icon" : "size-4 text-ui-fg-icon"} />
        <span className="truncate">{branches[0]?.name}</span>
      </span>
    );
  }
  return (
    <Select
      value={activeId}
      disabled={pending}
      onValueChange={(value) =>
        startTransition(async () => {
          if (value && (await setActiveBranch(String(value))).ok) router.refresh();
        })
      }
    >
      <SelectTrigger
        aria-label="Branch"
        className={
          sidebar
            ? "w-full border-ui-sidebar-divider bg-ui-sidebar-hover text-ui-sidebar-fg-strong hover:bg-ui-sidebar-hover/80 [&_svg]:text-ui-sidebar-icon"
            : "min-w-48"
        }
      >
        <MapPin className={sidebar ? "text-ui-sidebar-icon" : "text-ui-fg-icon"} />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
