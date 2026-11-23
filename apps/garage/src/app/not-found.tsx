import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { EmptyState } from "@/components/layout/empty-state";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page Not Found", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-background p-6">
      <BrandLogo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-xl border border-border bg-card">
        <EmptyState
          icon={SearchX}
          title="Page not found"
          description="The link may be mistyped, or the record was removed. Check the address, or start again from your home screen."
          action={
            <Link href="/" className={buttonVariants({ variant: "default" })}>
              Go to My Home
            </Link>
          }
        />
      </div>
    </div>
  );
}
