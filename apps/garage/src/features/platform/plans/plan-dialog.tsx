"use client";

import { useMemo, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { PresenceFor } from "@/components/ui/presence-for";
import { savePlanAction } from "./actions";
import { paiseToInput, planSchema, type PlanInput } from "./schemas";
import type { PlanRow } from "./queries";

export type EditablePlan = Pick<
  PlanRow,
  "id" | "code" | "name" | "description" | "priceMonthly" | "priceYearly" | "maxBranches" | "maxStaff" | "maxVehiclesPerMonth" | "trialDays" | "sortOrder" | "isPopular" | "isPublic" | "isActive" | "everUsed"
>;

const num = (v: number | null) => (v == null ? "" : String(v));

/**
 * Mounts the plan dialog for ?edit=new|<id> (an unknown id opens nothing) and keeps it on
 * screen while it animates out after the param is cleared.
 */
export function PlanDialogHost({ edit, plan, nextSortOrder }: { edit: string | null; plan: EditablePlan | null; nextSortOrder: number }) {
  const target = useMemo(() => (edit && (edit === "new" || plan) ? { key: edit, plan } : null), [edit, plan]);
  return <PresenceFor value={target}>{(t, open) => <PlanDialog key={t.key} plan={t.plan} nextSortOrder={nextSortOrder} open={open} />}</PresenceFor>;
}

/** Create (plan null) or edit a plan. Closing clears the param. */
function PlanDialog({ plan, nextSortOrder, open }: { plan: EditablePlan | null; nextSortOrder: number; open: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  // Close at once; the URL catches up when the navigation lands.
  const [closing, setClosing] = useState(false);
  const form = useForm<PlanInput>({
    resolver: zodResolver(planSchema, undefined, { raw: true }) as never,
    defaultValues: plan
      ? {
          code: plan.code,
          name: plan.name,
          description: plan.description ?? "",
          priceMonthly: paiseToInput(plan.priceMonthly),
          priceYearly: paiseToInput(plan.priceYearly),
          maxBranches: num(plan.maxBranches),
          maxStaff: num(plan.maxStaff),
          maxVehiclesPerMonth: num(plan.maxVehiclesPerMonth),
          trialDays: String(plan.trialDays),
          sortOrder: String(plan.sortOrder),
          isPopular: plan.isPopular,
          isPublic: plan.isPublic,
          isActive: plan.isActive,
        }
      : { code: "", name: "", description: "", priceMonthly: "", priceYearly: "", maxBranches: "", maxStaff: "", maxVehiclesPerMonth: "", trialDays: "14", sortOrder: String(nextSortOrder), isPopular: false, isPublic: true, isActive: true },
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const errors = formState.errors;
  const close = () => {
    setClosing(true);
    router.replace(pathname, { scroll: false });
  };

  function submit(values: PlanInput) {
    startTransition(async () => {
      const r = await savePlanAction(plan?.id ?? null, values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof PlanInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      close();
      router.refresh();
    });
  }

  const flag = (name: "isPopular" | "isPublic" | "isActive", label: string, help: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex items-start gap-2 txt-compact-small text-ui-fg-base">
          <Checkbox className="mt-0.5" checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
          <span>
            <span className="txt-compact-small-plus">{label}</span>
            <span className="block text-ui-fg-muted">{help}</span>
          </span>
        </label>
      )}
    />
  );

  return (
    <Dialog open={open && !closing} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{plan ? `Edit ${plan.name}` : "Create Plan"}</DialogTitle>
          <DialogDescription>Prices in rupees, before GST. Leave a price blank for contact-sales plans and a limit blank for unlimited.</DialogDescription>
        </DialogHeader>
        <form id="plan-form" method="post" onSubmit={handleSubmit(submit)} className="flex max-h-[70vh] flex-col gap-5 overflow-y-auto px-0.5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Plan Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} placeholder="Professional" />}
            </FormField>
            <FormField label="Code" required error={errors.code?.message} help={plan?.everUsed ? "Locked: garages have used this plan." : "Stored on subscriptions; can't change once garages use it."}>
              {(p) => <Input {...p} {...register("code")} className="font-mono" placeholder="professional" readOnly={plan?.everUsed} />}
            </FormField>
          </div>
          <FormField label="Description" error={errors.description?.message}>
            {(p) => <Textarea {...p} {...register("description")} rows={2} maxLength={300} placeholder="For single-branch workshops with a parts store" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Monthly Price (₹)" error={errors.priceMonthly?.message}>
              {(p) => <Input {...p} {...register("priceMonthly")} inputMode="decimal" className="txt-numeric" placeholder="2999" />}
            </FormField>
            <FormField label="Yearly Price (₹ per month)" error={errors.priceYearly?.message} help="Monthly rate when billed yearly.">
              {(p) => <Input {...p} {...register("priceYearly")} inputMode="decimal" className="txt-numeric" placeholder="2490" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Branches" error={errors.maxBranches?.message}>
              {(p) => <Input {...p} {...register("maxBranches")} inputMode="numeric" className="txt-numeric" placeholder="Unlimited" />}
            </FormField>
            <FormField label="Staff Logins" error={errors.maxStaff?.message}>
              {(p) => <Input {...p} {...register("maxStaff")} inputMode="numeric" className="txt-numeric" placeholder="Unlimited" />}
            </FormField>
            <FormField label="Vehicles per Month" error={errors.maxVehiclesPerMonth?.message}>
              {(p) => <Input {...p} {...register("maxVehiclesPerMonth")} inputMode="numeric" className="txt-numeric" placeholder="Unlimited" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Trial Days" required error={errors.trialDays?.message}>
              {(p) => <Input {...p} {...register("trialDays")} inputMode="numeric" className="txt-numeric" />}
            </FormField>
            <FormField label="Display Order" required error={errors.sortOrder?.message}>
              {(p) => <Input {...p} {...register("sortOrder")} inputMode="numeric" className="txt-numeric" />}
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {flag("isPopular", "Popular", "Highlighted on the plan cards.")}
            {flag("isPublic", "Public", "Garages can pick it themselves.")}
            {flag("isActive", "Active", "Inactive plans can't be chosen; current garages keep them.")}
          </div>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form="plan-form" disabled={pending}>
            {pending ? "Saving…" : plan ? "Save Plan" : "Create Plan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
