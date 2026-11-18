"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DetailList } from "@/components/layout/detail-list";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { ComboboxInput, FormSelect } from "@/components/forms/fields";
import { formatINR } from "@/lib/format";
import { gstinChecksumValid } from "@/lib/validation";
import { cn } from "@/lib/utils";
import type { LocationOptions } from "@/features/master/locations";
import { BILLING_CYCLES, CYCLE_LABELS, planLimitsText, yearlySavingPercent, type BillingCycle } from "@/features/subscription/rules";
import { createGarageAction, type InviteLink } from "./actions";
import { InviteLinkList, planPriceText } from "./garage-dialogs";
import { GARAGE_TYPE_LABELS, GARAGE_TYPES, provisionSchema, ROLE_OPTIONS, WIZARD_STEPS, type ProvisionInput } from "./schemas";
import type { ConsolePlan, WizardServiceOptions } from "./queries";

type Props = { plans: ConsolePlan[]; services: WizardServiceOptions; locations: LocationOptions };
type StepKey = (typeof WIZARD_STEPS)[number]["key"];

const TYPE_OPTIONS = GARAGE_TYPES.map((t) => ({ value: t, label: GARAGE_TYPE_LABELS[t] }));
const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));

function stepOf(field: string): number {
  const key = field.split(".")[0];
  const i = WIZARD_STEPS.findIndex((s) => s.key === key);
  return i < 0 ? 0 : i;
}

export function GarageWizard({ plans, services, locations }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; name: string; code: string; invites: InviteLink[] } | null>(null);

  const firstPlan = plans.find((p) => p.code === "professional") ?? plans[0];
  const form = useForm<ProvisionInput>({
    resolver: zodResolver(provisionSchema, undefined, { raw: true }) as never,
    mode: "onTouched",
    defaultValues: {
      basic: { name: "", code: "", type: "independent", gstin: "", email: "", phone: "", addressLine1: "", addressLine2: "", stateId: "", cityId: "", pincode: "" },
      team: { owner: { name: "", email: "", phone: "" }, members: [] },
      plan: { planId: firstPlan?.id ?? "", cycle: "monthly", startTrial: true, serviceIds: firstPlan ? (services.byPlan[firstPlan.id] ?? []) : [] },
      preferences: { requiresApproval: false },
    },
  });
  const { register, control, formState, setError, setValue, getValues, trigger, handleSubmit } = form;
  const errors = formState.errors;
  const members = useFieldArray({ control, name: "team.members" });

  // Unsaved-changes guard until the garage is created.
  const unsaved = useUnsavedChanges(formState.isDirty && !created);

  const stateId = useWatch({ control, name: "basic.stateId" });
  const planId = useWatch({ control, name: "plan.planId" });
  const cycle = useWatch({ control, name: "plan.cycle" }) as BillingCycle;
  const serviceIds = useWatch({ control, name: "plan.serviceIds" });
  const stateOptions = useMemo(() => locations.states.map((s) => ({ value: s.id, label: s.name })), [locations.states]);
  const cityOptions = useMemo(() => locations.cities.filter((c) => c.stateId === stateId).map((c) => ({ value: c.id, label: c.name })), [locations.cities, stateId]);
  const selectedPlan = plans.find((p) => p.id === planId);
  const offered = useMemo(() => new Set(services.byPlan[planId] ?? []), [services.byPlan, planId]);
  const categories = useMemo(() => {
    const out = new Map<string, WizardServiceOptions["services"]>();
    for (const s of services.services) if (offered.has(s.id)) out.set(s.category, [...(out.get(s.category) ?? []), s]);
    return [...out.entries()];
  }, [services.services, offered]);

  /** Client-side checks the schema can't do alone (GSTIN state prefix needs the state list). */
  function extraChecks(key: StepKey): boolean {
    if (key !== "basic") return true;
    const { gstin, stateId: sid } = getValues("basic");
    const st = locations.states.find((s) => s.id === sid);
    const g = (gstin ?? "").trim().toUpperCase();
    if (st && g && gstinChecksumValid(g) && g.slice(0, 2) !== st.gstCode) {
      setError("basic.gstin", { message: `This GSTIN is registered in another state. GSTINs in ${st.name} start with ${st.gstCode}.` });
      return false;
    }
    return true;
  }

  async function next() {
    const key = WIZARD_STEPS[step]!.key;
    if (key !== "review") {
      const ok = await trigger(key as FieldPath<ProvisionInput>);
      if (!ok || !extraChecks(key)) return;
    }
    setStep((s) => Math.min(s + 1, WIZARD_STEPS.length - 1));
  }

  function submit(values: ProvisionInput) {
    setFormError(null);
    startTransition(async () => {
      const r = await createGarageAction(values);
      if (!r.ok) {
        const entries = Object.entries(r.fieldErrors ?? {});
        for (const [field, messages] of entries) setError(field as FieldPath<ProvisionInput>, { message: messages[0] });
        if (entries.length) setStep(Math.min(...entries.map(([f]) => stepOf(f))));
        setFormError(r.message);
        return;
      }
      setCreated({ id: r.data.garageId, name: r.data.name, code: r.data.code, invites: r.data.invites });
    });
  }

  function pickPlan(id: string) {
    setValue("plan.planId", id, { shouldDirty: true, shouldValidate: true });
    setValue("plan.serviceIds", services.byPlan[id] ?? [], { shouldDirty: true });
  }

  function toggleServices(ids: string[], on: boolean) {
    const current = new Set(getValues("plan.serviceIds"));
    for (const id of ids) {
      if (on) current.add(id);
      else current.delete(id);
    }
    setValue("plan.serviceIds", [...current], { shouldDirty: true });
  }

  // Created: the one-time links are shown inline (not in a dismissible dialog) until the admin
  // moves on. Leaving drops them from memory; a new link can be issued from the Team tab.
  if (created) {
    return (
      <Card className="flex max-w-[720px] flex-col gap-5 p-6">
        <div>
          <h2 className="h2-core text-ui-fg-base">
            {created.name} created as <span className="font-mono">{created.code}</span>
          </h2>
          <p className="mt-1 txt-compact-small text-ui-fg-subtle">Send each person their own link on WhatsApp. Links work once and expire in 72 hours.</p>
        </div>
        {created.invites.length > 0 ? <InviteLinkList invites={created.invites} /> : <p className="txt-compact-small text-ui-fg-subtle">No logins to send.</p>}
        <p className="txt-compact-xsmall text-ui-fg-muted">These links aren&apos;t shown again. Issue a new one from the garage&apos;s Team tab if one is lost.</p>
        <div className="flex justify-end">
          <Button
            onClick={() => {
              const id = created.id;
              setCreated(null);
              form.reset();
              router.push(`/admin/garages/${id}`);
            }}
          >
            Go to Garage
          </Button>
        </div>
      </Card>
    );
  }

  const v = getValues();
  const stateName = locations.states.find((s) => s.id === v.basic.stateId)?.name;
  const cityName = locations.cities.find((c) => c.id === v.basic.cityId)?.name;

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <ol className="flex flex-wrap gap-2" aria-label="Steps">
        {WIZARD_STEPS.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              disabled={i > step}
              onClick={() => i < step && setStep(i)}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex h-8 items-center gap-2 rounded-control px-3 txt-compact-small-plus text-ui-fg-muted",
                i === step && "bg-ui-bg-base text-ui-fg-base hairline border-ui-border-base",
                i < step && "text-ui-fg-subtle hover:text-ui-fg-base",
              )}
            >
              <span className={cn("flex size-5 items-center justify-center rounded-full txt-compact-xsmall-plus", i < step ? "bg-ui-bg-interactive text-ui-fg-on-color" : "bg-ui-bg-component")}>
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              {s.label}
            </button>
          </li>
        ))}
      </ol>

      <Card className="px-6 py-6">
        <form
          id="garage-wizard"
          method="post"
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            // Enter on an earlier step moves on; only the review step creates the garage.
            if (step < WIZARD_STEPS.length - 1) {
              e.preventDefault();
              void next();
              return;
            }
            void handleSubmit(submit)(e);
          }}
        >
          {step === 0 && (
            <>
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <FormField label="Garage Name" required error={errors.basic?.name?.message}>
                  {(p) => <Input {...p} {...register("basic.name")} placeholder="Shree Ganesh Motors" autoComplete="off" />}
                </FormField>
                <FormField label="Garage Code" error={errors.basic?.code?.message} help="Leave empty for the next CVG number.">
                  {(p) => <Input {...p} {...register("basic.code")} className="font-mono uppercase" maxLength={16} placeholder="CVG012" />}
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Garage Type" required error={errors.basic?.type?.message}>
                  {(p) => <FormSelect {...p} control={control} name="basic.type" options={TYPE_OPTIONS} />}
                </FormField>
                <FormField label="GSTIN" error={errors.basic?.gstin?.message} help="Printed on tax invoices. Checked against the state.">
                  {(p) => <Input {...p} {...register("basic.gstin")} className="font-mono uppercase" maxLength={15} placeholder="08ABCDE1234F1Z5" />}
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Phone" required error={errors.basic?.phone?.message}>
                  {(p) => <Input {...p} {...register("basic.phone")} inputMode="tel" placeholder="0141 2345678" />}
                </FormField>
                <FormField label="Email" error={errors.basic?.email?.message}>
                  {(p) => <Input {...p} {...register("basic.email")} type="email" autoComplete="off" />}
                </FormField>
              </div>
              <FormField label="Address" required error={errors.basic?.addressLine1?.message}>
                {(p) => <Input {...p} {...register("basic.addressLine1")} placeholder="Plot 14, Tonk Road" />}
              </FormField>
              <Input aria-label="Address line 2" {...register("basic.addressLine2")} placeholder="Area, landmark" />
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label="State" required error={errors.basic?.stateId?.message}>
                  {(p) => (
                    <Controller
                      control={control}
                      name="basic.stateId"
                      render={({ field }) => (
                        <ComboboxInput
                          {...p}
                          value={field.value}
                          onBlur={field.onBlur}
                          onChange={(val) => {
                            field.onChange(val);
                            setValue("basic.cityId", "");
                          }}
                          options={stateOptions}
                          placeholder="Search states"
                        />
                      )}
                    />
                  )}
                </FormField>
                <FormField label="City" error={errors.basic?.cityId?.message}>
                  {(p) => (
                    <Controller
                      control={control}
                      name="basic.cityId"
                      render={({ field }) => (
                        <ComboboxInput {...p} value={field.value} onBlur={field.onBlur} onChange={field.onChange} options={cityOptions} disabled={!stateId} placeholder={stateId ? "Search cities" : "Choose a state first"} />
                      )}
                    />
                  )}
                </FormField>
                <FormField label="PIN Code" error={errors.basic?.pincode?.message}>
                  {(p) => <Input {...p} {...register("basic.pincode")} inputMode="numeric" maxLength={6} />}
                </FormField>
              </div>
              <p className="txt-compact-small text-ui-fg-muted">Logo upload arrives with file storage. The garage can add one from Garage Profile later.</p>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h2 className="txt-compact-medium-plus text-ui-fg-base">Owner</h2>
                <p className="txt-compact-small text-ui-fg-subtle">Gets the Garage Admin role. The email becomes their sign-in ID.</p>
              </div>
              <FormField label="Owner Name" required error={errors.team?.owner?.name?.message}>
                {(p) => <Input {...p} {...register("team.owner.name")} autoComplete="off" />}
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Email" required error={errors.team?.owner?.email?.message}>
                  {(p) => <Input {...p} {...register("team.owner.email")} type="email" autoComplete="off" />}
                </FormField>
                <FormField label="Mobile" required error={errors.team?.owner?.phone?.message}>
                  {(p) => <Input {...p} {...register("team.owner.phone")} inputMode="tel" placeholder="98290 12345" />}
                </FormField>
              </div>

              <div className="flex items-end justify-between gap-4 hairline-t border-ui-border-base pt-5">
                <div>
                  <h2 className="txt-compact-medium-plus text-ui-fg-base">Team</h2>
                  <p className="txt-compact-small text-ui-fg-subtle">Optional. People with an email get a login link; others are added as staff without one.</p>
                </div>
                <Button type="button" variant="secondary" size="small" onClick={() => members.append({ name: "", email: "", phone: "", roleKey: "service_advisor" })}>
                  <Plus />
                  Add Member
                </Button>
              </div>
              {errors.team?.members?.message && <p className="txt-compact-small text-ui-fg-error">{errors.team.members.message}</p>}
              {members.fields.map((f, i) => (
                <div key={f.id} className="grid gap-3 rounded-inner bg-ui-bg-subtle p-3 sm:grid-cols-2">
                  <FormField label="Name" required error={errors.team?.members?.[i]?.name?.message}>
                    {(p) => <Input {...p} {...register(`team.members.${i}.name`)} autoComplete="off" />}
                  </FormField>
                  <FormField label="Role" required error={errors.team?.members?.[i]?.roleKey?.message}>
                    {(p) => <FormSelect {...p} control={control} name={`team.members.${i}.roleKey`} options={ROLE_OPTIONS} />}
                  </FormField>
                  <FormField label="Email" error={errors.team?.members?.[i]?.email?.message}>
                    {(p) => <Input {...p} {...register(`team.members.${i}.email`)} type="email" autoComplete="off" />}
                  </FormField>
                  <FormField label="Mobile" error={errors.team?.members?.[i]?.phone?.message}>
                    {(p) => (
                      <div className="flex gap-2">
                        <Input {...p} {...register(`team.members.${i}.phone`)} inputMode="tel" />
                        <Button type="button" variant="transparent" size="icon" aria-label={`Remove member ${i + 1}`} onClick={() => members.remove(i)}>
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </FormField>
                </div>
              ))}
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="txt-compact-medium-plus text-ui-fg-base">Plan</h2>
                  {errors.plan?.planId?.message && <p className="txt-compact-small text-ui-fg-error">{errors.plan.planId.message}</p>}
                </div>
                <div className="w-44">
                  <FormSelect aria-label="Billing cycle" control={control} name="plan.cycle" options={BILLING_CYCLES.map((c) => ({ value: c, label: CYCLE_LABELS[c] }))} />
                </div>
              </div>
              <div role="radiogroup" aria-label="Plan" className="grid gap-3 sm:grid-cols-2">
                {plans.map((p) => {
                  const active = p.id === planId;
                  const saving = cycle === "yearly" ? yearlySavingPercent(p) : null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => pickPlan(p.id)}
                      className={cn(
                        "flex flex-col gap-1 rounded-inner hairline border-ui-border-base p-4 text-left hover:bg-ui-bg-base-hover",
                        active && "border-ui-border-interactive bg-ui-bg-highlight",
                      )}
                    >
                      <span className="txt-compact-medium-plus text-ui-fg-base">
                        {p.name}
                        {!p.isPublic && <span className="txt-compact-small text-ui-fg-muted"> · private</span>}
                      </span>
                      <span className="txt-compact-small text-ui-fg-subtle">
                        {planPriceText(p, cycle)}
                        {saving ? ` · saves ${saving}%` : ""}
                      </span>
                      <span className="txt-compact-xsmall text-ui-fg-muted">
                        {planLimitsText(p)}
                      </span>
                    </button>
                  );
                })}
              </div>
              {selectedPlan && selectedPlan.trialDays > 0 && (
                <Controller
                  control={control}
                  name="plan.startTrial"
                  render={({ field }) => (
                    <label className="flex items-center gap-2 txt-compact-small text-ui-fg-base">
                      <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(Boolean(c))} />
                      Start with a {selectedPlan.trialDays}-day free trial
                    </label>
                  )}
                />
              )}

              <div className="flex flex-wrap items-end justify-between gap-4 hairline-t border-ui-border-base pt-5">
                <div>
                  <h2 className="txt-compact-medium-plus text-ui-fg-base">Services Offered</h2>
                  <p className="txt-compact-small text-ui-fg-subtle">
                    {serviceIds.length} of {offered.size} master services. Copied into the garage&apos;s catalogue with default prices.
                  </p>
                  {errors.plan?.serviceIds?.message && <p className="txt-compact-small text-ui-fg-error">{errors.plan.serviceIds.message}</p>}
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="small" variant="transparent" onClick={() => toggleServices([...offered], true)}>
                    Select All
                  </Button>
                  <Button type="button" size="small" variant="transparent" onClick={() => toggleServices([...offered], false)}>
                    Clear
                  </Button>
                </div>
              </div>
              {categories.length === 0 ? (
                <p className="txt-compact-small text-ui-fg-muted">No active master services for this plan. Add them in Service Master.</p>
              ) : (
                <div className="flex max-h-96 flex-col gap-4 overflow-y-auto rounded-inner hairline border-ui-border-base p-4">
                  {categories.map(([category, list]) => {
                    const on = list.filter((s) => serviceIds.includes(s.id)).length;
                    return (
                      <fieldset key={category} className="flex flex-col gap-2">
                        <legend className="flex w-full items-center justify-between txt-compact-small-plus text-ui-fg-base">
                          <span>
                            {category} <span className="text-ui-fg-muted">· {on}/{list.length}</span>
                          </span>
                          <Button type="button" size="small" variant="link" onClick={() => toggleServices(list.map((s) => s.id), on < list.length)}>
                            {on < list.length ? "Select All" : "Clear"}
                          </Button>
                        </legend>
                        <div className="grid gap-1 sm:grid-cols-2">
                          {list.map((s) => (
                            <label key={s.id} className="flex items-center gap-2 txt-compact-small text-ui-fg-base">
                              <Checkbox checked={serviceIds.includes(s.id)} onCheckedChange={(c) => toggleServices([s.id], Boolean(c))} />
                              <span className="min-w-0 truncate">{s.name}</span>
                              <span className="ml-auto txt-numeric text-ui-fg-muted">{formatINR(s.price / 100)}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <Controller
                control={control}
                name="preferences.requiresApproval"
                render={({ field }) => (
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="txt-compact-medium-plus text-ui-fg-base">Require Approval</p>
                      <p className="txt-compact-small text-ui-fg-subtle">The garage starts as Pending Approval and nobody can use it until someone approves it here.</p>
                    </div>
                    <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Require approval" />
                  </div>
                )}
              />
              {[
                ["Welcome Email", "Sends the owner a welcome email. Needs an email provider."],
                ["WhatsApp Notifications", "Sends job and invoice updates to customers on WhatsApp. Needs WhatsApp Business."],
                ["Custom Memberships", "Lets the garage sell its own membership plans. Arrives with Membership in R2."],
              ].map(([label, help]) => (
                <div key={label} className="flex items-start justify-between gap-4 hairline-t border-ui-border-base pt-4">
                  <div>
                    <p className="txt-compact-medium-plus text-ui-fg-muted">{label}</p>
                    <p className="txt-compact-small text-ui-fg-muted">{help} Not available yet.</p>
                  </div>
                  <Switch checked={false} disabled aria-label={`${label} (not available yet)`} />
                </div>
              ))}
            </>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-6">
              <ReviewSection title="Basic Info" onEdit={() => setStep(0)}>
                <DetailList
                  items={[
                    ["Garage", v.basic.name],
                    ["Code", <span key="c" className="font-mono">{v.basic.code?.toUpperCase() || "Next CVG number"}</span>],
                    ["Type", GARAGE_TYPE_LABELS[v.basic.type as keyof typeof GARAGE_TYPE_LABELS]],
                    ["GSTIN", v.basic.gstin ? <span key="g" className="font-mono">{v.basic.gstin.toUpperCase()}</span> : null],
                    ["Phone", v.basic.phone],
                    ["Email", v.basic.email],
                    ["Address", [v.basic.addressLine1, v.basic.addressLine2, cityName, stateName, v.basic.pincode].filter(Boolean).join(", ")],
                  ]}
                />
              </ReviewSection>
              <ReviewSection title="Owner & Team" onEdit={() => setStep(1)}>
                <DetailList
                  items={[
                    ["Owner", `${v.team.owner.name} · ${v.team.owner.email}`],
                    ["Mobile", v.team.owner.phone],
                    ...v.team.members.map(
                      (m, i) => [`Member ${i + 1}`, `${m.name} · ${ROLE_LABEL[m.roleKey] ?? m.roleKey}${m.email ? ` · ${m.email}` : " · no login"}`] as [string, string],
                    ),
                  ]}
                />
              </ReviewSection>
              <ReviewSection title="Plan & Cycle" onEdit={() => setStep(2)}>
                <DetailList
                  items={[
                    ["Plan", selectedPlan?.name],
                    ["Price", selectedPlan ? planPriceText(selectedPlan, cycle) : null],
                    ["Start", selectedPlan && v.plan.startTrial && selectedPlan.trialDays > 0 ? `${selectedPlan.trialDays}-day trial` : "Paid from today"],
                    ["Services", `${v.plan.serviceIds.length} master services`],
                  ]}
                />
              </ReviewSection>
              <ReviewSection title="Preferences" onEdit={() => setStep(3)}>
                <DetailList items={[["Initial Status", v.preferences.requiresApproval ? "Pending Approval" : selectedPlan && v.plan.startTrial && selectedPlan.trialDays > 0 ? "Trial" : "Active"]]} />
              </ReviewSection>
            </div>
          )}

          {formError && (
            <p role="alert" className="txt-compact-small text-ui-fg-error">
              {formError}
            </p>
          )}
        </form>
      </Card>

      <div className="flex items-center justify-between gap-2">
        {step === 0 ? (
          <Button variant="transparent" nativeButton={false} render={<Link href="/admin/garages" />}>
            Cancel
          </Button>
        ) : (
          <Button variant="transparent" onClick={() => setStep((s) => s - 1)} disabled={pending}>
            Back
          </Button>
        )}
        {/* Distinct keys: if React reused the Continue node as the submit button, the click that
            reaches Review would finish as a form submit and create the garage unreviewed. */}
        {step < WIZARD_STEPS.length - 1 ? (
          <Button key="continue" type="button" onClick={next}>
            Continue
          </Button>
        ) : (
          <Button key="create" type="submit" form="garage-wizard" disabled={pending}>
            Create Garage
          </Button>
        )}
      </div>
      {unsaved.dialog}
    </div>
  );
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="txt-compact-medium-plus text-ui-fg-base">{title}</h2>
        <Button type="button" variant="link" size="small" onClick={onEdit}>
          Edit
        </Button>
      </div>
      {children}
    </section>
  );
}
