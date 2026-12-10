"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { PointsInput } from "@/components/forms/points-input";
import { FormDatePicker, FormSelect } from "@/components/forms/fields";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { SOURCE_OPTIONS, VehiclePicker, type Can } from "@/features/check-in/new-check-in";
import type { CheckInVehicleOption } from "@bms-carvolf/core/features/check-in/schemas";
import { LineCards, SummaryFields, type LinesForm } from "@/features/estimates/lines-editor";
import type { EstimateFormOptions } from "@bms-carvolf/core/features/estimates/queries";
import { createServiceOrder } from "@bms-carvolf/core/features/job-sheets/actions";
import { fittingCatalogue } from "@bms-carvolf/core/features/job-sheets/fitment";
import { createServiceOrderSchema, type CreateServiceOrderInput } from "@bms-carvolf/core/features/job-sheets/create-schema";

type Staff = { id: string; name: string }[];

/**
 * Create Job Card on one page, as in the reference flow: vehicle and owner, the visit,
 * services, parts and charges with the GST summary. Saves the Job ID and the Job Card
 * together, then opens it.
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
  can: Can;
  options: EstimateFormOptions;
  /** Garage has Job Card Services on (Garage Features). */
  services?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<CheckInVehicleOption | null>(prefill);
  const [openJob, setOpenJob] = useState<string | null>(prefill?.openJob?.jobNumber ?? null);
  const form = useForm<CreateServiceOrderInput>({
    resolver: zodResolver(createServiceOrderSchema, undefined, { raw: true }) as never,
    defaultValues: {
      vehicleId: prefill?.id ?? "",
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
  const staffOptions = [{ value: "", label: "Not assigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))];
  // Only parts that fit the picked vehicle's make and model (fitment is recorded per model, not variant).
  const modelId = picked?.modelId ?? null;
  const fitting = useMemo(() => fittingCatalogue(options, modelId), [options, modelId]);
  const fitHint = !picked
    ? ""
    : modelId
      ? `Showing parts that fit the ${picked.make} ${picked.model} and universal parts. `
      : `${picked.make} ${picked.model} isn't linked to a model in the vehicle master, so every part is shown. `;

  function pick(v: CheckInVehicleOption | null) {
    setPicked(v);
    setOpenJob(v?.openJob?.jobNumber ?? null);
    setValue("vehicleId", v?.id ?? "", { shouldDirty: true, shouldValidate: formState.isSubmitted });
    setValue("allowSecondOpenJob", false);
    // Start from the last saved km; the advisor corrects it to what the meter shows now.
    setValue("odometerIn", v?.lastOdometerKm != null ? String(v.lastOdometerKm) : "", { shouldDirty: true, shouldValidate: formState.isSubmitted });
  }

  function submit(values: CreateServiceOrderInput) {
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
          <Card>
            <CardHeader>
              <CardTitle>Vehicle and Owner</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <VehiclePicker value={picked} onChange={pick} can={can} error={errors.vehicleId?.message} />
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

          <Card>
            <CardHeader>
              <CardTitle>Visit</CardTitle>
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
