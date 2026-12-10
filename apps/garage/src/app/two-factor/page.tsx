import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand/brand-logo";
import { SignOutLink } from "@/features/account/change-password-form";
import { TwoFactorSetup } from "@/features/account/two-factor-setup";
import { getContext, homeFor } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Two-Step Sign-In", robots: { index: false, follow: false } };

/**
 * Where a console account without two-step sign-in lands (G11). Every other page and action is
 * closed to it (src/server/auth/session.ts) until set-up is done.
 */
export default function TwoFactorPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-background p-6">
      <BrandLogo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6">
        <Suspense fallback={<div className="h-96" />}>
          <Body />
        </Suspense>
      </div>
    </div>
  );
}

async function Body() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  if (ctx.mustChangePassword || !ctx.mustSetUpMfa) redirect(homeFor(ctx));
  return (
    <>
      <TwoFactorSetup email={ctx.user.email} />
      <div className="mt-4 flex justify-center">
        <SignOutLink />
      </div>
    </>
  );
}
