"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, RotateCcw } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PresenceFor } from "@/components/ui/presence-for";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { MODULE_DESCRIPTIONS } from "@/config/module-descriptions";
import { MODULE_ICONS } from "@/config/module-icons";
import { CURRENT_RELEASE, MODULE_GROUPS, type ModuleKey } from "@/config/modules";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { applyModuleStateAction } from "./actions";

export type FeatureScope = { kind: "all"; garages: number } | { kind: "garage"; id: string; name: string; code: string; planName: string | null };

/** One module as the page shows it, for one garage or across all garages. */
export type FeatureItem = {
  key: ModuleKey;
  label: string;
  group: string;
  release: number;
  alwaysOn: boolean;
  /** One garage: on or off. All garages: how many have it on. */
  on: boolean;
  count?: number;
  /** One garage: the plan's default and the override, if any. */
  planDefault?: boolean;
  override?: { enabled: boolean; reason: string | null; updatedBy: string | null; updatedAt: Date } | null;
  /** All garages: how many have an override on it. */
  overridden?: number;
};

type Target = "on" | "off" | "plan";
type Change = { keys: ModuleKey[]; target: Target; label: string; affected: string };

const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/**
 * Garage Features: a switch per feature, grouped as the garage's side menu groups them, for one
 * garage or every garage at once. Every change is confirmed with what it affects and asks why
 * (it lands in each garage's activity log); Reset to Plan puts a garage back on its plan.
 */
export function FeaturesPanel({ scope, items }: { scope: FeatureScope; items: FeatureItem[] }) {
  const [change, setChange] = useState<Change | null>(null);
  const all = scope.kind === "all";
  const n = all ? scope.garages : 1;
  const switchable = items.filter((i) => !i.alwaysOn);
  const onCount = switchable.filter((i) => i.on).length;
  const overrides = all ? switchable.reduce((s, i) => s + (i.overridden ?? 0), 0) : switchable.filter((i) => i.override).length;
  const groups = MODULE_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length);
  const where = all ? (n === 1 ? "the 1 garage" : `all ${plural(n, "garage")}`) : scope.name;

  function toggle(item: FeatureItem, next: boolean) {
    const affected = all
      ? next
        ? `${plural(n - (item.count ?? 0), "garage")} that have it off get it.`
        : `${plural(item.count ?? 0, "garage")} that have it on lose it. Their data is kept.`
      : next
        ? `Staff at ${where} see it within a minute, if their role allows it.`
        : `It disappears for everyone at ${where} within a minute. Their data is kept.`;
    setChange({ keys: [item.key], target: next ? "on" : "off", label: `Turn ${item.label} ${next ? "on" : "off"} for ${where}?`, affected });
  }

  function resetOne(item: FeatureItem) {
    setChange({
      keys: [item.key],
      target: "plan",
      label: `Reset ${item.label} to the plan${all ? " for every garage" : ""}?`,
      affected: all
        ? `${plural(item.overridden ?? 0, "garage")} with an override go back to what their plan includes.`
        : `${item.label} will be ${item.planDefault ? "on" : "off"}, as ${scope.planName ? `the ${scope.planName} plan` : "the garage's plan"} sets it.`,
    });
  }

  function bulk(target: Target) {
    const keys = switchable.map((i) => i.key);
    setChange({
      keys,
      target,
      label: target === "plan" ? `Reset every feature to the plan for ${where}?` : `Turn every feature ${target} for ${where}?`,
      affected:
        target === "plan"
          ? `${plural(overrides, "override")} ${overrides === 1 ? "is" : "are"} removed; each garage gets what its plan includes.`
          : `All ${switchable.length} switchable features. Overview, Garage Profile, Settings and Subscription are always on.${target === "off" ? " Data is kept." : ""}`,
    });
  }

  return (
    <section aria-labelledby="features-heading" className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-6 py-5">
        <div className="min-w-0">
          <h2 id="features-heading" className="text-lg font-semibold">
            {all ? "All Garages" : scope.name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {all ? (
              `Changes apply to ${where}.`
            ) : (
              <>
                <span className="font-mono">{scope.code}</span> · {scope.planName ? `${scope.planName} plan` : "No live plan"} · {onCount} of {switchable.length} on
                {overrides ? ` · ${plural(overrides, "override")}` : ""}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {overrides > 0 && (
            <Button variant="ghost" onClick={() => bulk("plan")}>
              <RotateCcw />
              Reset All to Plan
            </Button>
          )}
          <Button variant="outline" onClick={() => bulk("off")}>
            Turn All Off
          </Button>
          <Button variant="outline" onClick={() => bulk("on")}>
            Turn All On
          </Button>
        </div>
      </header>

      {groups.map((g) => (
        <div key={g.key} className="px-6 pt-6 last:pb-2">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.label}</h3>
          <ul className="mt-2">
            {g.items.map((item) => {
              const Icon = MODULE_ICONS[item.key];
              const mixed = all && (item.count ?? 0) > 0 && (item.count ?? 0) < n;
              return (
                <li key={item.key} className="flex items-center gap-4 border-b border-border py-4 last:border-0">
                  <Icon className={cn("size-5 shrink-0", item.on || mixed ? "text-primary" : "text-muted-foreground")} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {item.label}
                      {item.release > CURRENT_RELEASE && <StatusBadge>Release {item.release}</StatusBadge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {MODULE_DESCRIPTIONS[item.key]}
                      {" · "}
                      {item.alwaysOn ? "Every garage has it" : all ? `On for ${formatNumber(item.count ?? 0)} of ${formatNumber(n)}` : sourceLine(item, scope.kind === "garage" ? scope.planName : null)}
                    </p>
                    {all && (item.overridden ?? 0) > 0 && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{plural(item.overridden ?? 0, "garage")} set apart from their plan</p>
                    )}
                    {!all && item.override?.reason && <p className="mt-0.5 text-xs text-muted-foreground">Reason: {item.override.reason}</p>}
                  </div>
                  {item.alwaysOn ? (
                    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Lock className="size-4" aria-hidden />
                      Always On
                    </span>
                  ) : (
                    <div className="flex items-center gap-3">
                      {(all ? (item.overridden ?? 0) > 0 : Boolean(item.override)) && (
                        <Button size="sm" variant="ghost" onClick={() => resetOne(item)}>
                          <RotateCcw />
                          Reset to Plan
                        </Button>
                      )}
                      {mixed && <span className="text-xs text-muted-foreground">Mixed</span>}
                      <Switch
                        checked={item.on}
                        onCheckedChange={(v) => toggle(item, v)}
                        aria-label={`${item.label}: ${all ? `on for ${item.count ?? 0} of ${n} garages` : item.on ? "on" : "off"}`}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <PresenceFor value={change}>{(kept, o) => <ChangeDialog scope={scope} change={kept} open={o} onClose={() => setChange(null)} />}</PresenceFor>
    </section>
  );
}

/** Why a garage has a feature on or off: its plan, or CarVolf's override. */
function sourceLine(item: FeatureItem, planName: string | null): string {
  if (item.override) return `Turned ${item.override.enabled ? "on" : "off"} by ${item.override.updatedBy ?? "CarVolf"} on ${formatDate(item.override.updatedAt)}`;
  if (!planName) return item.on ? "On" : "Off: no live plan";
  return item.planDefault ? `From the ${planName} plan` : `Not in the ${planName} plan`;
}

function ChangeDialog({ scope, change, open, onClose }: { scope: FeatureScope; change: Change; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const reset = change.target === "plan";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reset && reason.trim().length < 3) {
      setError("Enter why, for the garages' activity logs.");
      return;
    }
    startTransition(async () => {
      const r = await applyModuleStateAction({
        garageId: scope.kind === "garage" ? scope.id : null,
        moduleKeys: change.keys,
        target: change.target,
        reason: reset ? undefined : reason,
      });
      if (!r.ok) {
        setError(r.fieldErrors?.reason?.[0] ?? r.message);
        return;
      }
      toast.success(r.message);
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{change.label}</DialogTitle>
          <DialogDescription>{change.affected}</DialogDescription>
        </DialogHeader>
        <form id="feature-change-form" method="post" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {!reset ? (
            <FormField label="Reason" required error={error ?? undefined} help="Saved in each garage's activity log.">
              {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2} placeholder="Pilot of Workshop Monitor agreed with the owner" />}
            </FormField>
          ) : (
            error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )
          )}
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button type="submit" form="feature-change-form" variant={change.target === "off" ? "destructive" : "default"} disabled={busy}>
            {busy ? "Saving…" : reset ? "Reset to Plan" : change.target === "on" ? "Turn On" : "Turn Off"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
