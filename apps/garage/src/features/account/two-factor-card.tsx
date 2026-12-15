"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { TwoFactorSetup } from "./two-factor-setup";
import { disableMfa } from "@bms-carvolf/core/features/account/two-factor-actions";

/**
 * My Profile in the garage app: two-step sign-in is optional here (F-21). Off: a button opens the
 * set-up in place. On: turning it off asks for the password again.
 */
export function TwoFactorCard({ email, enabled }: { email: string; enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mode, setMode] = useState<"idle" | "setup" | "disable">("idle");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!enabled && mode === "setup") {
    return <TwoFactorSetup email={email} place="garage" onDone={() => setMode("idle")} />;
  }

  if (enabled && mode === "disable") {
    return (
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          startTransition(async () => {
            const r = await disableMfa(password);
            setPassword("");
            if (!r.ok) {
              setError(r.fieldErrors?.password?.[0] ?? r.message);
              return;
            }
            toast.success("Two-step sign-in is off.");
            setMode("idle");
            router.refresh();
          });
        }}
      >
        <p className="text-sm text-muted-foreground">Your password alone will sign you in again. Your authenticator and backup codes stop working.</p>
        <FormField label="Password" required error={error ?? undefined} help="Your current password, to confirm it's you.">
          {(p) => <Input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </FormField>
        <div className="flex gap-2">
          <Button type="submit" variant="destructive" disabled={pending || !password}>
            {pending ? "Turning Off…" : "Turn Off Two-Step Sign-In"}
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setMode("idle")}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {enabled ? "On. You sign in with your password and a code from your authenticator app." : "Off. Turn it on to also ask for a code from an authenticator app on your phone after your password."}
      </p>
      <div>
        <Button variant="outline" size="sm" onClick={() => setMode(enabled ? "disable" : "setup")}>
          {enabled ? "Turn Off" : "Turn On"}
        </Button>
      </div>
    </div>
  );
}
