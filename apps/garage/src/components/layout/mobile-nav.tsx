"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** Phone/tablet navigation: the sidebar content in a sheet. */
export function MobileNav({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="transparent"
            size="icon"
            aria-label="Open navigation"
            className="text-ui-sidebar-fg hover:bg-ui-sidebar-hover hover:text-ui-sidebar-fg-strong"
          />
        }
      >
        <Menu />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 bg-ui-sidebar-bg p-0" data-sidebar onClick={() => setOpen(false)}>
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
