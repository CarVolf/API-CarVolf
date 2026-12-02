"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Label } from "@bms-carvolf/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@bms-carvolf/ui/input-otp";
import { authClient, signIn } from "@/lib/auth-client";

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
  // Two-step sign-in (console): after the password, a code from the authenticator or a backup code.
  const [step, setStep] = useState<"password" | "code">("password");
  const [useBackup, setUseBackup] = useState(false);
  const [code, setCode] = useState("");
  // "Trust this device": skip the code on this browser for 30 days (TRUSTED_DEVICE_DAYS, auth.ts).
  const [trustDevice, setTrustDevice] = useState(false);

  function finish() {
    // "/" routes each person to their home; an explicit ?next= wins.
    router.replace(safeNext(params.get("next")));
    router.refresh();
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    setError(null);
    setPending(true);
    const form = new FormData(formEl);
    const email = String(form.get("email"));
    const password = String(form.get("password"));

    const { data, error } = await signIn.email({ email, password });

    setPending(false);
    if (error) {
      // 429 comes from the sign-in rate limit (src/server/auth/auth.ts): 5 tries a minute per IP.
      // A 429 is either the per-IP limit (a minute) or the per-account limit, whose message says how long.
      const tooMany = error.message?.startsWith("Too many sign-in attempts") ? error.message : "Too many sign-in attempts. Try again in a minute.";
      setError(error.status === 429 ? tooMany : (error.message ?? "Couldn't sign in. Check the email and password."));
      return;
    }
    // Clear typed credentials: Next keeps visited pages alive in the background, and on a
    // shared counter PC the next person must not find the previous user's details here.
    formEl.reset();
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      setStep("code");
      return;
    }
    finish();
  }

  async function onCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const value = code.trim();
    const { error } = useBackup ? await authClient.twoFactor.verifyBackupCode({ code: value, trustDevice }) : await authClient.twoFactor.verifyTotp({ code: value, trustDevice });
    setPending(false);
    setCode("");
    if (error) {
      if (error.status === 401 && /expired|invalid two factor cookie|not found/i.test(error.message ?? "")) {
        setStep("password");
        setError("That sign-in took too long. Enter your password again.");
        return;
      }
      const locked = error.status === 429 || /lock/i.test(error.message ?? "");
      setError(locked ? "Too many wrong codes. Wait 15 minutes, then try again." : useBackup ? "That backup code didn't work. Each one works once." : "That code didn't match. Codes change every 30 seconds; enter the one showing now.");
      return;
    }
    finish();
  }

  if (step === "code") {
    return (
      <form method="post" onSubmit={onCode} className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {useBackup ? "Enter one of the backup codes you saved when you set up two-step sign-in." : "Enter the 6-digit code from your authenticator app."}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">{useBackup ? "Backup Code" : "Code"}</Label>
          {useBackup ? (
            <Input id="code" name="code" required autoComplete="off" autoCapitalize="none" className="font-mono" value={code} onChange={(e) => setCode(e.target.value)} />
          ) : (
            <InputOTP id="code" maxLength={6} inputMode="numeric" pattern="^[0-9]*$" autoComplete="one-time-code" autoFocus value={code} onChange={setCode}>
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          )}
        </div>
        <label className="flex items-start gap-2 text-sm text-foreground">
          <Checkbox className="mt-0.5" checked={trustDevice} onCheckedChange={(v) => setTrustDevice(Boolean(v))} />
          <span>
            <span className="font-medium">Trust this device for 30 days</span>
            <span className="block text-muted-foreground">No code on this browser until then. Leave it off on a shared computer.</span>
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending || (!useBackup && code.length !== 6) || (useBackup && !code.trim())}>
          {pending ? "Checking…" : "Verify"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setUseBackup(!useBackup);
            setCode("");
            setError(null);
          }}
        >
          {useBackup ? "Use Authenticator Code" : "Use a Backup Code"}
        </Button>
      </form>
    );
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
