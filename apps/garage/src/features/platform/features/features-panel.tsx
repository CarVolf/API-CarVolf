"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PresenceFor } from "@/components/ui/presence-for";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { CURRENT_RELEASE, MODULE_GROUPS, MODULES } from "@/config/modules";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { resetModuleOverrideAction, setModuleOverrideAction } from "./actions";
import type { FeatureRow, OverrideState } from "./schemas";
import { switchState } from "@/config/status";

const OPTIONS: { value: OverrideState; label: string }[] = [
  { value: "plan", label: "Plan" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

type Pending = { row: FeatureRow; to: OverrideState };

export function FeaturesPanel({ garage, planName, rows }: { garage: { id: string; name: string }; planName: string | null; rows: FeatureRow[] }) {
  const [changing, setChanging] = useState<Pending | null>(null);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const groups = MODULE_GROUPS.map((g) => ({ ...g, rows: MODULES.filter((m) => m.group === g.key).map((m) => byKey.get(m.key)!) })).filter((g) => g.rows.length);

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`group-${g.key}`} className="rounded-card hairline border-ui-border-base bg-ui-bg-base">
          <h3 id={`group-${g.key}`} className="hairline-b border-ui-border-base px-4 py-3 h3-core text-ui-fg-base">
            {g.label}
          </h3>
          <ul>
            {g.rows.map((r) => (
              <li key={r.key} className="flex flex-col gap-3 hairline-b border-ui-border-base px-4 py-3 last:border-0 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 txt-compact-medium-plus text-ui-fg-base">
                    {r.label}
                    {r.release > CURRENT_RELEASE && <Badge>Release {r.release}</Badge>}
                  </p>
                  <p className="txt-compact-small text-ui-fg-muted">
                    {r.alwaysOn ? "Every garage has this module." : r.planDefault ? `In ${planName ?? "plan"}` : planName ? `Not in ${planName}` : "No live plan"}
                    {r.override && (
                      <>
                        {" · "}
                        Turned {r.override.enabled ? "on" : "off"} by {r.override.updatedBy ?? "CarVolf"} on {formatDate(r.override.updatedAt)}
                        {r.override.reason ? `: ${r.override.reason}` : ""}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {r.alwaysOn ? (
                    <span className="flex items-center gap-1.5 txt-compact-small text-ui-fg-subtle">
                      <Lock className="size-4 text-ui-fg-icon" aria-hidden />
                      Always On
                    </span>
                  ) : (
                    <OverrideControl row={r} onPick={(to) => setChanging({ row: r, to })} />
                  )}
                  <Badge color={switchState[r.effective ? "on" : "off"].color} className="w-12 justify-center">
                    {switchState[r.effective ? "on" : "off"].label}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <PresenceFor value={changing}>{(kept, o) => <ChangeDialog garage={garage} planName={planName} pending={kept} open={o} onClose={() => setChanging(null)} />}</PresenceFor>
    </div>
  );
}

function OverrideControl({ row, onPick }: { row: FeatureRow; onPick: (to: OverrideState) => void }) {
  const current: OverrideState = row.override ? (row.override.enabled ? "on" : "off") : "plan";
  return (
    <div role="group" aria-label={`${row.label} setting`} className="flex gap-0.5 rounded-control-lg bg-ui-bg-component p-0.5">
      {OPTIONS.map((o) => {
        const active = o.value === current;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => !active && onPick(o.value)}
            className={cn(
              "h-8 rounded-control px-3 txt-compact-small-plus text-ui-fg-subtle outline-none hover:text-ui-fg-base focus-visible:ring-2 focus-visible:ring-ui-border-interactive",
              active && "bg-ui-bg-base text-ui-fg-base hairline border-ui-border-base",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function ChangeDialog({ garage, planName, pending, open, onClose }: { garage: { id: string; name: string }; planName: string | null; pending: Pending; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const { row, to } = pending;
  const reset = to === "plan";
  const resultOn = reset ? row.planDefault : to === "on";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reset && reason.trim().length < 3) {
      setError("Enter why this garage gets a different setting from its plan.");
      return;
    }
    startTransition(async () => {
      const r = reset
        ? await resetModuleOverrideAction({ garageId: garage.id, moduleKey: row.key })
        : await setModuleOverrideAction({ garageId: garage.id, moduleKey: row.key, enabled: to === "on", reason });
      if (!r.ok) {
        setError(r.fieldErrors?.reason?.[0] ?? r.message);
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  const title = reset ? `Reset ${row.label} to the plan?` : `Turn ${row.label} ${to} for ${garage.name}?`;
  const outcome = reset
    ? `${row.label} will be ${resultOn ? "on" : "off"}, as in ${planName ?? "the garage's plan"}.`
    : resultOn
      ? `${row.label} stays on even if the plan doesn't include it. Staff still need the role right to open it.`
      : `${row.label} disappears for everyone at ${garage.name}. Their data is kept.`;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{outcome} Signed-in staff see the change within a minute.</DialogDescription>
        </DialogHeader>
        <form id="override-form" method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {!reset ? (
            <FormField label="Reason" required error={error ?? undefined}>
              {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2} placeholder="Pilot of Workshop Monitor agreed with the owner" />}
            </FormField>
          ) : (
            error && <p className="txt-compact-small text-ui-fg-error" role="alert">{error}</p>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form="override-form" disabled={busy}>
            {busy ? "Saving…" : reset ? "Reset to Plan" : `Turn ${to === "on" ? "On" : "Off"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
