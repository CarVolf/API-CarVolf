"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function SignOutButton({ tone = "default" }: { tone?: "default" | "sidebar" }) {
  const router = useRouter();
  return (
    <Button
      variant={tone === "sidebar" ? "transparent" : "secondary"}
      size="small"
      className={cn(
        tone === "sidebar" &&
          "justify-start px-2 text-ui-sidebar-fg hover:bg-ui-sidebar-hover hover:text-ui-sidebar-fg-strong [&_svg]:text-ui-sidebar-icon",
      )}
      onClick={async () => {
        await signOut();
        router.replace("/login");
        router.refresh();
      }}
    >
      <LogOut />
      Sign Out
    </Button>
  );
}
