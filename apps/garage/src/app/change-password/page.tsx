import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ChangePasswordForm, SignOutLink } from "@/features/account/change-password-form";
import { getContext, homeFor } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Change Password", robots: { index: false, follow: false } };

/**
 * Where everyone signed in with a temporary password from CarVolf lands. Every other page and
 * action is closed to them (src/server/auth/session.ts) until they pick their own password.
 */
export default function ChangePasswordPage() {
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
  if (!ctx.mustChangePassword) redirect(homeFor(ctx));
  return (
    <>
      <h1 className="text-2xl font-semibold text-foreground">Choose Your Password</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        You signed in as <span className="text-foreground">{ctx.user.email}</span> with a temporary password from CarVolf. Replace it with your own to continue.
      </p>
      <ChangePasswordForm />
      <div className="mt-4 flex justify-center">
        <SignOutLink />
      </div>
    </>
  );
}
