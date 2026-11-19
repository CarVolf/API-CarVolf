import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { ChangePasswordForm, SignOutLink } from "@/features/account/change-password-form";
import { getContext, homeFor } from "@/server/auth/session";

export const metadata: Metadata = { title: "Change Password", robots: { index: false, follow: false } };

/**
 * Where everyone signed in with a temporary password from CarVolf lands. Every other page and
 * action is closed to them (src/server/auth/session.ts) until they pick their own password.
 */
export default function ChangePasswordPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-ui-bg-subtle p-6">
      <Logo variant="dark" className="w-40" />
      <div className="w-full max-w-md rounded-card hairline border-ui-border-base bg-ui-bg-base p-6">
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
      <h1 className="h1-core text-ui-fg-base">Choose Your Password</h1>
      <p className="mt-1 mb-6 txt-small text-ui-fg-subtle">
        You signed in as <span className="text-ui-fg-base">{ctx.user.email}</span> with a temporary password from CarVolf. Replace it with your own to continue.
      </p>
      <ChangePasswordForm />
      <div className="mt-4 flex justify-center">
        <SignOutLink />
      </div>
    </>
  );
}
