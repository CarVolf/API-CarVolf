"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/lib/auth-client";

/** Only allow same-origin relative redirects to avoid open-redirect abuse. */
function safeNext(value: string | null) {
  // Same-origin paths only: "//host" and "/\\host" are treated as other sites by browsers.
  return value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";
}

export function AuthForm({
  defaults,
}: {
  /** Development-only prefill; never passed in production (see login page). */
  defaults?: { email: string; password: string };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    setError(null);
    setPending(true);
    const form = new FormData(formEl);
    const email = String(form.get("email"));
    const password = String(form.get("password"));

    const { error } = await signIn.email({ email, password });

    setPending(false);
    if (error) {
      // 429 comes from the sign-in rate limit (src/server/auth/auth.ts): 5 tries a minute per IP.
      // A 429 is either the per-IP limit (a minute) or the per-account limit, whose message says how long.
      const tooMany = error.message?.startsWith("Too many sign-in attempts") ? error.message : "Too many sign-in attempts. Try again in a minute.";
      setError(error.status === 429 ? tooMany : (error.message ?? "Couldn't sign in. Check the email and password."));
      return;
    }
    // "/" routes each person to their home; an explicit ?next= wins.
    // Clear typed credentials: Next keeps visited pages alive in the background, and on a
    // shared counter PC the next person must not find the previous user's details here.
    formEl.reset();
    router.replace(safeNext(params.get("next")));
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={defaults?.email}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          defaultValue={defaults?.password}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Signing In…" : "Sign In"}
      </Button>
    </form>
  );
}
