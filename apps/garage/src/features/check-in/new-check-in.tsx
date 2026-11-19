"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, CarFront, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { FormSelect, SelectInput } from "@/components/forms/fields";
import { FUEL_LEVELS, JOB_SOURCES } from "@/config/checklists";
import { createVehicle } from "@/features/vehicles/actions";
import { OwnerPicker } from "@/features/vehicles/owner-picker";
import { FUEL_LABELS, FUELS, type OwnerOption } from "@/features/vehicles/schemas";
import { formatMobile } from "@/lib/validation";
import { createServiceOrder } from "@/features/job-sheets/actions";
import { checkIn, searchCheckInVehicles } from "./actions";
import { checkInSchema, FUEL_KEYS, serviceOrderSchema, SOURCE_KEYS, type CheckInVehicleOption, type ServiceOrderInput } from "./schemas";
import { Presence } from "@/components/ui/presence";

type Can = { createCustomer: boolean; createVehicle: boolean };
type Staff = { id: string; name: string }[];
/** check_in: New Check-In (creates the Job ID). service_order: Create Service Order (Job ID and its Service Order). */
type Mode = "check_in" | "service_order";

const COPY: Record<Mode, { title: string; description: string; submit: string; pending: string }> = {
  check_in: {
    title: "New Check-In",
    description: "Find the vehicle, record how it arrived and what the customer reports. Creates the Job ID.",
    submit: "Check In Vehicle",
    pending: "Checking In…",
  },
  service_order: {
    title: "Create Service Order",
    description: "Find the vehicle, record the odometer and the work requested. Services and parts are added on the Service Order next.",
    submit: "Create Service Order",
    pending: "Creating…",
  },
};

/** The page-header button; opens straight away for ?vehicle=<id> (and ?new=1 from Quick Operations). */
export function NewCheckInButton({
  staff,
  prefill,
  defaultAdvisorId,
  can,
  defaultOpen = false,
  mode = "check_in",
}: {
  staff: Staff;
  prefill: CheckInVehicleOption | null;
  defaultAdvisorId: string | null;
  can: Can;
  /** Open on arrival (?new=1 from Quick Operations). */
  defaultOpen?: boolean;
  mode?: Mode;
}) {
  const [open, setOpen] = useState(Boolean(prefill) || defaultOpen);
  const [dirty, setDirty] = useState(false);
  const unsaved = useUnsavedChanges(open && dirty);
  const close = unsaved.guardOpenChange(setOpen);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        {COPY[mode].title}
      </Button>
      <Sheet open={open} onOpenChange={close}>
        <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
          <SheetHeader>
            <SheetTitle>{COPY[mode].title}</SheetTitle>
            <SheetDescription>{COPY[mode].description}</SheetDescription>
          </SheetHeader>
          <Presence open={open}>
            {() => (
              <CheckInForm
                staff={staff}
                prefill={prefill}
                defaultAdvisorId={defaultAdvisorId}
                can={can}
                mode={mode}
                onDirtyChange={setDirty}
                onCancel={() => close(false)}
                onDone={() => setOpen(false)}
              />
            )}
          </Presence>
          {unsaved.dialog}
        </SheetContent>
      </Sheet>
    </>
  );
}

const FUEL_OPTIONS = [{ value: "", label: "Not recorded" }, ...FUEL_KEYS.map((k) => ({ value: k, label: FUEL_LEVELS[k] }))];
const SOURCE_OPTIONS = SOURCE_KEYS.map((k) => ({ value: k, label: JOB_SOURCES[k] }));

function CheckInForm({
  staff,
  prefill,
  defaultAdvisorId,
  can,
  mode,
  onDirtyChange,
  onCancel,
  onDone,
}: {
  staff: Staff;
  prefill: CheckInVehicleOption | null;
  defaultAdvisorId: string | null;
  can: Can;
  mode: Mode;
  /** A vehicle picked or anything typed, and not being saved: closing asks first. */
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<CheckInVehicleOption | null>(prefill);
  const [openJob, setOpenJob] = useState<string | null>(prefill?.openJob?.jobNumber ?? null);
  const form = useForm<ServiceOrderInput>({
    resolver: zodResolver(mode === "service_order" ? serviceOrderSchema : checkInSchema, undefined, { raw: true }) as never,
    defaultValues: {
      vehicleId: prefill?.id ?? "",
      odometerIn: "",
      fuelIn: "",
      source: "walk_in",
      complaint: "",
      advisorStaffId: defaultAdvisorId && staff.some((s) => s.id === defaultAdvisorId) ? defaultAdvisorId : "",
      engineerStaffId: "",
      allowSecondOpenJob: false,
    },
  });
  const { register, handleSubmit, control, setValue, setError, formState } = form;
  const errors = formState.errors;
  const unsavedEdits = formState.isDirty && !pending;
  useEffect(() => {
    onDirtyChange(unsavedEdits);
    return () => onDirtyChange(false);
  }, [unsavedEdits, onDirtyChange]);
  const staffOptions = [{ value: "", label: "Not assigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))];

  function pick(v: CheckInVehicleOption | null) {
    setPicked(v);
    setOpenJob(v?.openJob?.jobNumber ?? null);
    setValue("vehicleId", v?.id ?? "", { shouldDirty: true, shouldValidate: formState.isSubmitted });
    setValue("allowSecondOpenJob", false);
  }

  function submit(values: ServiceOrderInput) {
    startTransition(async () => {
      const r = mode === "service_order" ? await createServiceOrder(values) : await checkIn(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof ServiceOrderInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      if ("openJob" in r.data) {
        setOpenJob(r.data.openJob.jobNumber);
        toast.error(`This vehicle already has an open job, ${r.data.openJob.jobNumber}. Confirm below to start another.`);
        return;
      }
      toast.success(r.message);
      onDone();
      if (mode === "service_order") router.push(`/job-sheets/${r.data.id}`);
      else router.replace(`/check-in?job=${r.data.id}`, { scroll: false });
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-6 px-4" noValidate>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 txt-compact-small-plus text-ui-fg-subtle">Vehicle</legend>
        <VehiclePicker value={picked} onChange={pick} can={can} error={errors.vehicleId?.message} />
        {picked && openJob && (
          <div role="alert" className="flex flex-col gap-3 rounded-inner hairline border-ui-tag-orange-border bg-ui-tag-orange-bg p-3 txt-compact-small text-ui-tag-orange-text">
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-mono">{picked.registrationNo}</span> already has an open job,{" "}
                <span className="font-mono">{openJob}</span>
                . Continue only if this is a separate visit.
              </span>
            </p>
            <Controller
              control={control}
              name="allowSecondOpenJob"
              render={({ field }) => (
                <label className="flex items-center gap-2 txt-compact-small-plus">
                  <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                  Start a second job for this vehicle
                </label>
              )}
            />
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 txt-compact-small-plus text-ui-fg-subtle">Visit</legend>
        <div className="grid gap-5 sm:grid-cols-3">
          <FormField label="Odometer (km)" required error={errors.odometerIn?.message}>
            {(p) => <Input {...p} {...register("odometerIn")} inputMode="numeric" autoComplete="off" placeholder="45210" />}
          </FormField>
          <FormField label="Fuel" error={errors.fuelIn?.message}>
            {(p) => <FormSelect {...p} control={control} name="fuelIn" options={FUEL_OPTIONS} />}
          </FormField>
          <FormField label="Source" required error={errors.source?.message}>
            {(p) => <FormSelect {...p} control={control} name="source" options={SOURCE_OPTIONS} />}
          </FormField>
        </div>
        {mode === "service_order" ? (
          <FormField label="Work Requested" required error={errors.complaint?.message} help="What the customer wants done, and any complaint in their words.">
            {(p) => <Textarea {...p} {...register("complaint")} rows={3} maxLength={1000} placeholder="Periodic service at 45,000 km. Front brakes squeal when stopping." />}
          </FormField>
        ) : (
          <FormField label="Complaint" required error={errors.complaint?.message} help="In the customer's words: what, since when, and when it happens.">
            {(p) => <Textarea {...p} {...register("complaint")} rows={3} maxLength={1000} placeholder="Grinding noise from the front when braking, since last week." />}
          </FormField>
        )}
        <div className={mode === "service_order" ? "grid gap-5 sm:grid-cols-2" : "contents"}>
          <FormField label="Service Advisor" error={errors.advisorStaffId?.message}>
            {(p) => <FormSelect {...p} control={control} name="advisorStaffId" options={staffOptions} />}
          </FormField>
          {mode === "service_order" && (
            <FormField label="Assigned Engineer" error={errors.engineerStaffId?.message}>
              {(p) => <FormSelect {...p} control={control} name="engineerStaffId" options={staffOptions} />}
            </FormField>
          )}
        </div>
      </fieldset>

      <SheetFooter className="sticky bottom-0 -mx-4 flex-row justify-end gap-2 hairline-t border-ui-border-base bg-ui-bg-base">
        <Button type="button" variant="transparent" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? COPY[mode].pending : COPY[mode].submit}
        </Button>
      </SheetFooter>
    </form>
  );
}

// ---------- Vehicle: find by registration or mobile, or add one inline ----------

function VehiclePicker({ value, onChange, can, error }: { value: CheckInVehicleOption | null; onChange: (v: CheckInVehicleOption | null) => void; can: Can; error?: string }) {
  const [mode, setMode] = useState<"search" | "new">("search");

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-inner hairline border-ui-border-base bg-ui-bg-subtle px-3 py-2">
        <div className="min-w-0">
          <p className="truncate txt-compact-small-plus text-ui-fg-base">
            <span className="font-mono">{value.registrationNo}</span> · {value.make} {value.model}
          </p>
          <p className="txt-compact-xsmall text-ui-fg-muted">
            {value.customerName} · <span className="txt-numeric">{formatMobile(value.customerPhone)}</span>
          </p>
        </div>
        <Button type="button" size="small" variant="transparent" onClick={() => onChange(null)}>
          <X />
          Change
        </Button>
      </div>
    );
  }
  return mode === "search" ? (
    <VehicleSearch onPick={onChange} onNew={can.createVehicle ? () => setMode("new") : undefined} error={error} />
  ) : (
    <NewVehicle canCreateCustomer={can.createCustomer} onCreated={onChange} onCancel={() => setMode("search")} />
  );
}

function VehicleSearch({ onPick, onNew, error }: { onPick: (v: CheckInVehicleOption) => void; onNew?: () => void; error?: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CheckInVehicleOption[] | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const t = setTimeout(() => {
      startTransition(async () => {
        const r = await searchCheckInVehicles(term);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        setResults(r.data);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const showResults = q.trim().length >= 2 && results !== null;

  return (
    <div className="flex flex-col gap-2">
      <FormField label="Find Vehicle" required error={error} help="Registration number, owner's mobile or owner's name.">
        {(p) => (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ui-fg-icon" aria-hidden />
              <Input
                {...p}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder="MH 12 AB 3456 or 98290 12345"
                autoComplete="off"
                className="pl-9"
                role="combobox"
                aria-expanded={showResults}
                aria-controls="check-in-vehicle-results"
              />
            </div>
            {onNew && (
              <Button type="button" variant="secondary" onClick={onNew}>
                <CarFront />
                New Vehicle
              </Button>
            )}
          </div>
        )}
      </FormField>
      {showResults && (
        <div id="check-in-vehicle-results" className="rounded-inner hairline border-ui-border-base" aria-live="polite">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 txt-compact-small text-ui-fg-muted">
              {pending ? "Searching…" : onNew ? "No vehicle matches. Add it as a new vehicle." : "No vehicle matches."}
            </p>
          ) : (
            <ul role="listbox" className="max-h-72 overflow-y-auto">
              {results.map((v) => (
                <li key={v.id} role="option" aria-selected={false} className="hairline-b border-ui-border-base last:border-0">
                  <button
                    type="button"
                    onClick={() => onPick(v)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover focus-visible:outline-none"
                  >
                    <span className="min-w-0">
                      <span className="block truncate txt-compact-small-plus text-ui-fg-base">
                        <span className="font-mono">{v.registrationNo}</span> · {v.make} {v.model}
                      </span>
                      <span className="block truncate txt-compact-xsmall text-ui-fg-muted">
                        {v.customerName} · <span className="txt-numeric">{formatMobile(v.customerPhone)}</span>
                      </span>
                    </span>
                    {v.openJob && (
                      <span className="shrink-0 txt-compact-xsmall text-ui-tag-orange-text">
                        Open job <span className="font-mono">{v.openJob.jobNumber}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const VEHICLE_FUEL_OPTIONS = [{ value: "", label: "Not specified" }, ...FUELS.map((f) => ({ value: f, label: FUEL_LABELS[f] }))];

/**
 * Minimal vehicle record for the counter: owner, registration, make, model, fuel. Saved with
 * the Vehicles module's own action and validation; the full profile can be completed later.
 */
function NewVehicle({ canCreateCustomer, onCreated, onCancel }: { canCreateCustomer: boolean; onCreated: (v: CheckInVehicleOption) => void; onCancel: () => void }) {
  const [owner, setOwner] = useState<OwnerOption | null>(null);
  const [values, setValues] = useState({ registrationNo: "", make: "", model: "", fuel: "" });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [existing, setExisting] = useState<{ registrationNo: string; ownerName: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (k: keyof typeof values) => (v: string) => setValues((s) => ({ ...s, [k]: v }));

  async function pickByRegistration(registration: string, id?: string) {
    const r = await searchCheckInVehicles(registration);
    const match = r.ok ? (id ? r.data.find((v) => v.id === id) : r.data[0]) : undefined;
    if (match) onCreated(match);
    else toast.error("Search for the vehicle to pick it.");
  }

  function create() {
    startTransition(async () => {
      const r = await createVehicle({
        customerId: owner?.id ?? "",
        registrationNo: values.registrationNo,
        make: values.make,
        model: values.model,
        fuel: (values.fuel || undefined) as never,
      });
      if (!r.ok) {
        const f = r.fieldErrors ?? {};
        setErrors({ customerId: f.customerId?.[0], registrationNo: f.registrationNo?.[0], make: f.make?.[0], model: f.model?.[0], fuel: f.fuel?.[0] });
        toast.error(r.message);
        return;
      }
      setErrors({});
      if ("existing" in r.data) {
        setExisting({ registrationNo: r.data.existing.registrationNo, ownerName: r.data.existing.ownerName });
        return;
      }
      toast.success(r.message);
      await pickByRegistration(values.registrationNo, r.data.id);
    });
  }

  return (
    <div
      className="flex flex-col gap-4 rounded-inner hairline border-ui-border-base p-3"
      onKeyDown={(e) => {
        // These inputs sit inside the check-in form: Enter adds the vehicle, not the job.
        // Skip when an inner control (the owner picker) already handled it.
        if (e.key === "Enter" && !e.defaultPrevented && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          create();
        }
      }}
    >
      <p className="txt-compact-small-plus text-ui-fg-base">New Vehicle</p>
      <OwnerPicker value={owner} onChange={setOwner} canCreateCustomer={canCreateCustomer} error={errors.customerId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Registration Number" required error={errors.registrationNo}>
          {(p) => <Input {...p} value={values.registrationNo} onChange={(e) => set("registrationNo")(e.target.value)} autoComplete="off" placeholder="MH 12 AB 3456" className="font-mono uppercase" />}
        </FormField>
        <FormField label="Fuel" error={errors.fuel}>
          {(p) => <SelectInput {...p} value={values.fuel} onChange={set("fuel")} options={VEHICLE_FUEL_OPTIONS} />}
        </FormField>
        <FormField label="Make" required error={errors.make}>
          {(p) => <Input {...p} value={values.make} onChange={(e) => set("make")(e.target.value)} autoComplete="off" placeholder="Maruti Suzuki" />}
        </FormField>
        <FormField label="Model" required error={errors.model}>
          {(p) => <Input {...p} value={values.model} onChange={(e) => set("model")(e.target.value)} autoComplete="off" placeholder="Swift" />}
        </FormField>
      </div>
      {existing && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-inner hairline border-ui-tag-orange-border bg-ui-tag-orange-bg p-3 txt-compact-small text-ui-tag-orange-text">
          <span>
            <span className="font-mono">{existing.registrationNo}</span> is already in your garage, owned by {existing.ownerName}.
          </span>
          <Button type="button" size="small" variant="secondary" onClick={() => startTransition(() => pickByRegistration(existing.registrationNo))}>
            Use This Vehicle
          </Button>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="transparent" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="secondary" onClick={create} disabled={pending}>
          {pending ? "Adding…" : "Add Vehicle"}
        </Button>
      </div>
    </div>
  );
}
