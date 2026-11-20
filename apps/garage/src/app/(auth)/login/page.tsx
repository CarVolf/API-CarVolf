import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign In" };

/**
 * Development-only test login prefill. NODE_ENV is inlined at build time, so production
 * builds never read or render these values.
 */
function devLoginDefaults() {
  if (process.env.NODE_ENV !== "development" || process.env.DEV_LOGIN_AUTOFILL !== "true") return undefined;
  const email = process.env.SEED_OWNER_EMAIL;
  const password = process.env.SEED_OWNER_PASSWORD;
  return email && password ? { email, password } : undefined;
}

export default function LoginPage() {
  const defaults = devLoginDefaults();
  return (
    <>
      <h1 className="text-2xl font-semibold text-foreground">Sign In</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        {defaults
          ? "Test owner account filled in (development only)."
          : "Use the email your garage or CarVolf registered for you."}
      </p>
      <Suspense>
        <AuthForm defaults={defaults} />
      </Suspense>
    </>
  );
}
