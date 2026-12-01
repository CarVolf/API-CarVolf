import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { SetPasswordForm } from "@/features/staff/set-password-form";

export const metadata: Metadata = { title: "Set Password", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function SetPasswordPage({ searchParams }: PageProps<"/set-password">) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-background p-6">
      <BrandLogo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6">
        <Suspense fallback={<div className="h-72" />}>
          <Body searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/set-password">["searchParams"] }) {
  const { token, uid } = await searchParams;
  if (typeof token !== "string" || typeof uid !== "string" || !token || !uid) {
    return (
      <>
        <h1 className="text-2xl font-semibold text-foreground">Link Incomplete</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Open the full link your Garage Admin sent you, or ask them for a new one.</p>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Go to Sign In
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold text-foreground">Set Your Password</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">You sign in to CarVolf Garage with your email and this password. The link works once.</p>
      <SetPasswordForm uid={uid} token={token} />
    </>
  );
}
