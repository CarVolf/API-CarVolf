"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser print dialog; pair with print CSS that hides app chrome. */
export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button onClick={() => window.print()}>
      <Printer />
      {label}
    </Button>
  );
}
