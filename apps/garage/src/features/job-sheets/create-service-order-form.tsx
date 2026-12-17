"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { PointsInput } from "@/components/forms/points-input";
import { FormDatePicker, FormSelect } from "@/components/forms/fields";
import { Stepper } from "@/components/carvolf/stepper";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { SOURCE_OPTIONS, VehiclePicker, type Can } from "@/features/check-in/new-check-in";
import { CustomerStep, OwnershipStep, ownerOf, type BroughtByDraft } from "./visit-party";
import type { OwnerOption } from "@bms-carvolf/core/features/vehicles/schemas";
import type { CheckInVehicleOption } from "@bms-carvolf/core/features/check-in/schemas";
import { LineCards, SummaryFields, type LinesForm } from "@/features/estimates/lines-editor";
import type { EstimateFormOptions } from "@bms-carvolf/core/features/estimates/queries";
import { createServiceOrder } from "@bms-carvolf/core/features/job-sheets/actions";
import { fittingCatalogue } from "@bms-carvolf/core/features/job-sheets/fitment";
import { createServiceOrderSchema, type CreateServiceOrderInput, type Party } from "@bms-carvolf/core/features/job-sheets/create-schema";

type Staff = { id: string; name: string }[];

const STEPS = ["Vehicle", "Customer", "Ownership", "Job Card Details"];
const NO_BROUGHT_BY: BroughtByDraft = { name: "", phone: "", relation: "", authorized: false };

/**
 * Create Job Card on one page, vehicle first: 1. find or register the vehicle, 2. the customer
 * for this visit, 3. how they relate to it (same owner, new owner, or someone else brought it),
 * then the visit, services, parts and charges with the GST summary. Saves the Job ID and the
 * Job Card together (and an owner change, if any), then opens it.
 */
export function CreateServiceOrderForm({
  staff,
  prefill,
  defaultAdvisorId,
  can,
  options,
  services = true,
}: {
  staff: Staff;
  prefill: CheckInVehicleOption | null;
  defaultAdvisorId: string | null;
  can: Can & { changeOwner: boolean };
  options: EstimateFormOptions;
  /** Garage has Job Card Services on (Garage Features). */
  services?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<CheckInVehicleOption | null>(prefill);
  const [openJob, setOpenJob] = useState<string | null>(prefill?.openJob?.jobNumber ?? null);
  // Steps 2 and 3. The vehicle's owner is the starting customer; the advisor changes it if needed.
  const [customer, setCustomer] = useState<OwnerOption | null>(prefill ? ownerOf(prefill) : null);
  const [party, setParty] = useState<Party | "">(prefill ? "same_owner" : "");
  const [broughtBy, setBroughtBy] = useState<BroughtByDraft>(NO_BROUGHT_BY);
  const [confirmed, setConfirmed] = useState(false);
  const [stepErrors, setStepErrors] = useState<{ customer?: string; party?: string; confirm?: string }>({});
  const form = useForm<CreateServiceOrderInput>({
    resolver: zodResolver(createServiceOrderSchema, undefined, { raw: true }) as never,
    defaultValues: {
      vehicleId: prefill?.id ?? "",
      expectedOwnerId: prefill?.customerId ?? "",
      partyCustomerId: "",
      broughtByName: "",
      broughtByPhone: "",
      broughtByRelation: "",
      broughtByAuthorized: false,
      odometerIn: prefill?.lastOdometerKm != null ? String(prefill.lastOdometerKm) : "",
      source: "walk_in",
      complaint: "",
      advisorStaffId: defaultAdvisorId && staff.some((s) => s.id === defaultAdvisorId) ? defaultAdvisorId : "",
      engineerStaffId: "",
      expectedDate: "",
      allowSecondOpenJob: false,
      services: [],
      parts: [],
      charges: [],
      discountMode: "amount",
      discountValue: "",
      withGst: true,
      notes: "",
    },
  });
  const { register, handleSubmit, control, setValue, setError, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const lines = form as unknown as LinesForm;
  const step = !picked ? 0 : !customer ? 1 : !party || (party === "new_owner" && !confirmed) ? 2 : 3;
  const staffOptions = [{ value: "", label: "Not assigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))];
  // Only parts that fit the picked vehicle's make and model (fitment is recorded per model, not variant).
  const modelId = picked?.modelId ?? null;
  const fitting = useMemo(() => fittingCatalogue(options, modelId), [options, modelId]);
  const fitHint = !picked
    ? ""
    : modelId
      ? `Showing parts that fit the ${picked.make} ${picked.model} and universal parts. `
      : `${picked.make} ${picked.model} isn't linked to a model in the vehicle master, so every part is shown. `;

  function chooseCustomer(c: OwnerOption | null, v: CheckInVehicleOption | null = picked) {
    setCustomer(c);
    setBroughtBy(NO_BROUGHT_BY);
    setConfirmed(false);
    setStepErrors({});
    // The owner defaults to Same Owner; anyone else has to be chosen as New Owner or Brought By.
    setParty(c && v && c.id === v.customerId ? "same_owner" : "");
  }

  function pick(v: CheckInVehicleOption | null) {
    setPicked(v);
    setValue("expectedOwnerId", v?.customerId ?? "");
    chooseCustomer(v ? ownerOf(v) : null, v);
    setOpenJob(v?.openJob?.jobNumber ?? null);
    setValue("vehicleId", v?.id ?? "", { shouldDirty: true, shouldValidate: formState.isSubmitted });
    setValue("allowSecondOpenJob", false);
    // Start from the last saved km; the advisor corrects it to what the meter shows now.
    setValue("odometerIn", v?.lastOdometerKm != null ? String(v.lastOdometerKm) : "", { shouldDirty: true, shouldValidate: formState.isSubmitted });
  }

  /** Steps 2 and 3 live outside the form fields; check them and fold them into the values. */
  function withParty(values: CreateServiceOrderInput): CreateServiceOrderInput | null {
    if (!picked) return values; // the vehicle field reports this one
    const errs: typeof stepErrors = {};
    if (!customer) errs.customer = "Choose the customer for this visit.";
    else if (!party) errs.party = `Choose how ${customer.name} is related to ${picked.registrationNo}.`;
    else if (party === "new_owner" && !confirmed) errs.confirm = "Tick to confirm the new owner.";
    setStepErrors(errs);
    if (Object.keys(errs).length || !customer || !party) return null;
    const linked = party === "new_owner" || (party === "brought_by" && customer.id !== picked.customerId);
    const typed = party === "brought_by" && !linked;
    return {
      ...values,
      party,
      partyCustomerId: linked ? customer.id : "",
      broughtByName: typed ? broughtBy.name : "",
      broughtByPhone: typed ? broughtBy.phone : "",
      broughtByRelation: party === "brought_by" ? broughtBy.relation : "",
      broughtByAuthorized: party === "brought_by" ? broughtBy.authorized : false,
    };
  }

  function submit(raw: CreateServiceOrderInput) {
    const values = withParty(raw);
    if (!values) {
      toast.error("Finish the customer and ownership steps.");
      return;
    }
    startTransition(async () => {
      const r = await createServiceOrder(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as never, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      if ("openJob" in r.data) {
        setOpenJob(r.data.openJob.jobNumber);
        toast.error(`This vehicle already has an open job, ${r.data.openJob.jobNumber}. Confirm below to start another.`);
        return;
      }
      toast.success(r.message);
      unsaved.markSaved();
      router.push(`/job-sheets/${r.data.id}`);
    });
  }

  return (
    <>
      <form method="post" onSubmit={handleSubmit(submit)} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]" noValidate>
        <div className="flex min-w-0 flex-col gap-4">
          <Stepper steps={STEPS} current={step} aria-label="Create Job Card steps" />

          <Card>
            <CardHeader>
              <CardTitle>1. Vehicle</CardTitle>
              <CardDescription>Search by registration number or VIN, or register a new vehicle with its owner.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <VehiclePicker value={picked} onChange={pick} can={can} vehicleFirst error={errors.vehicleId?.message} />
              {picked && openJob && (
                <div role="alert" className="flex flex-col gap-3 rounded-md border border-warning/30 bg-warning-subtle p-3 text-sm text-warning-text">
                  <p className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      <span className="font-mono">{picked.registrationNo}</span> already has an open job, <span className="font-mono">{openJob}</span>. Continue only if this is a separate visit.
                    </span>
                  </p>
                  <Controller
                    control={control}
                    name="allowSecondOpenJob"
                    render={({ field }) => (
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                        Start a second job for this vehicle
                      </label>
                    )}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {picked && (
            <Card>
              <CardHeader>
                <CardTitle>2. Customer</CardTitle>
                <CardDescription>Who this visit is for. Starts with the current owner.</CardDescription>
              </CardHeader>
              <CardContent>
                <CustomerStep vehicle={picked} value={customer} onChange={(c) => chooseCustomer(c)} canCreateCustomer={can.createCustomer} error={stepErrors.customer} />
              </CardContent>
            </Card>
          )}

          {picked && customer && (
            <Card>
              <CardHeader>
                <CardTitle>3. Ownership</CardTitle>
                <CardDescription>
                  Current owner: <span className="font-medium text-foreground">{picked.customerName}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OwnershipStep
                  vehicle={picked}
                  customer={customer}
                  party={party}
                  onParty={(p) => {
                    setParty(p);
                    setConfirmed(false);
                    setStepErrors({});
                  }}
                  broughtBy={broughtBy}
                  onBroughtBy={setBroughtBy}
                  confirmed={confirmed}
                  onConfirmed={setConfirmed}
                  canChangeOwner={can.changeOwner}
                  errors={{
                    party: stepErrors.party ?? errors.party?.message,
                    confirm: stepErrors.confirm,
                    name: errors.broughtByName?.message,
                    phone: errors.broughtByPhone?.message,
                    relation: errors.broughtByRelation?.message,
                  }}
                />
                {errors.partyCustomerId?.message && (
                  <p role="alert" className="mt-2 text-xs text-destructive">
                    {errors.partyCustomerId.message}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>4. Job Card Details</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Odometer (km)" required error={errors.odometerIn?.message} help={picked?.lastOdometerKm != null ? `Last saved: ${picked.lastOdometerKm.toLocaleString("en-IN")} km` : undefined}>
                  {(p) => <Input {...p} {...register("odometerIn")} inputMode="numeric" autoComplete="off" placeholder="45210" className="tabular-nums" />}
                </FormField>
                <FormField label="Source" required error={errors.source?.message}>
                  {(p) => <FormSelect {...p} control={control} name="source" options={SOURCE_OPTIONS} />}
                </FormField>
              </div>
              <FormField label="Work Requested" error={errors.complaint?.message} help="Optional. One point per line, in the customer's words. Press Enter for the next point.">
                {(p) => (
                  <Controller
                    control={control}
                    name="complaint"
                    render={({ field }) => (
                      <PointsInput {...p} label="Work requested point" value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} placeholder="Periodic service at 45,000 km" />
                    )}
                  />
                )}
              </FormField>
              <div className="grid gap-5 sm:grid-cols-3">
                <FormField label="Service Advisor" error={errors.advisorStaffId?.message}>
                  {(p) => <FormSelect {...p} control={control} name="advisorStaffId" options={staffOptions} />}
                </FormField>
                <FormField label="Assigned Engineer" error={errors.engineerStaffId?.message}>
                  {(p) => <FormSelect {...p} control={control} name="engineerStaffId" options={staffOptions} />}
                </FormField>
                <FormField label="Expected Delivery" error={errors.expectedDate?.message}>
                  {(p) => <FormDatePicker {...p} control={control} name="expectedDate" fromYear={new Date().getFullYear()} />}
                </FormField>
              </div>
            </CardContent>
          </Card>

          <LineCards
            form={lines}
            options={fitting}
            showServices={services}
            autoAddParts
            partsHint={`${fitHint}Parts picked from inventory are reserved when the Job Card is created; a typed name is an outside part, billed but not taken from stock.`}
          />

          <Card>
            <CardContent>
              <FormField label="Notes" error={errors.notes?.message} help="Instructions for the workshop. Shown on the Job Card.">
                {(p) => <Textarea {...p} {...register("notes")} rows={3} placeholder="Customer will collect after 6 pm. Keep the old brake pads." />}
              </FormField>
            </CardContent>
          </Card>
        </div>

        <div className="xl:sticky xl:top-4 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Job Card Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <SummaryFields form={lines} interState={false} />
              <div className="flex flex-col gap-2">
                <Button type="submit" disabled={pending}>
                  {pending ? "Creating…" : "Create Job Card"}
                </Button>
                <Button variant="ghost" asChild><Link href="/job-sheets">Cancel</Link></Button>
              </div>
              <p className="text-xs text-muted-foreground">Creates the Job ID and the Job Card. {services ? "Services and parts" : "Parts and charges"} can still be changed until work is complete.</p>
            </CardContent>
          </Card>
        </div>
      </form>
      {unsaved.dialog}
    </>
  );
}
