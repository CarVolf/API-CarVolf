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
      <SheetTrigger asChild><Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            className="text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-fg-strong"><Menu /></Button></SheetTrigger>
      <SheetContent side="left" className="w-72 bg-sidebar p-0" data-sidebar onClick={() => setOpen(false)}>
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}
