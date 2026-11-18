"use client";

import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** Row actions on the plans table. Edit opens the plan dialog through ?edit=. */
export function PlanRowMenu({ planId, planName }: { planId: string; planName: string }) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="transparent" size="icon-small" aria-label={`Actions for ${planName}`} />}>
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => router.push(`/admin/plans?edit=${planId}`, { scroll: false })}>Edit Plan</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
