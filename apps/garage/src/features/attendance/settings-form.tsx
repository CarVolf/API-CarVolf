"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Input } from "@bms-carvolf/ui/input";
import { Switch } from "@bms-carvolf/ui/switch";
import { FormField } from "@/components/forms/form-field";
import { SelectInput } from "@/components/forms/fields";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { saveAttendanceSettings } from "@bms-carvolf/core/features/attendance/actions";
import { timeOptions } from "@bms-carvolf/core/features/attendance/rules";
import { attendanceSettingsSchema, LEAVE_TYPE_LABELS, PAID_LEAVE_TYPES, WEEKDAYS, type AttendanceSettingsInput } from "@bms-carvolf/core/features/attendance/settings";

const TIMES = timeOptions(30);

/** Attendance rules: week off, default shift, late/half-day/overtime thresholds, check-in checks, leave quota. */
export function AttendanceSettingsForm({ defaults }: { defaults: AttendanceSettingsInput }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<AttendanceSettingsInput>({
    resolver: zodResolver(attendanceSettingsSchema, undefined, { raw: true }) as never,
    defaultValues: defaults,
  });
  const { control, register, handleSubmit, setError, setValue, reset, formState } = form;
  const errors = formState.errors;
  const weekOff = (useWatch({ control, name: "weekOff" }) ?? []) as number[];
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);

  function submit(values: AttendanceSettingsInput) {
    startTransition(async () => {
      const r = await saveAttendanceSettings(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof AttendanceSettingsInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      reset(values);
      router.refresh();
    });
  }

  function fillLocation() {
    if (!navigator.geolocation) return void toast.error("This browser can't share its location. Enter the coordinates instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue("latitude", Number(pos.coords.latitude.toFixed(6)), { shouldDirty: true });
        setValue("longitude", Number(pos.coords.longitude.toFixed(6)), { shouldDirty: true });
        toast.success("Location filled in from this device. Save to keep it.");
      },
      (err) => toast.error(err.code === 1 ? "Location permission was denied. Allow it for this site and try again." : "Couldn't get the location. Try again."),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 },
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex max-w-[720px] flex-col gap-4" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Working Days and Shift</CardTitle>
          <CardDescription>A staff member&apos;s own Shift on their staff record wins over the default shift.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Weekly Off</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {WEEKDAYS.map((d, i) => (
                <label key={d} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    aria-label={d}
                    checked={weekOff.includes(i)}
                    onCheckedChange={(on) => setValue("weekOff", on ? [...weekOff, i] : weekOff.filter((x) => x !== i), { shouldDirty: true })}
                  />
                  {d}
                </label>
              ))}
            </div>
            {errors.weekOff?.message && <p className="text-xs text-destructive">{errors.weekOff.message}</p>}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Default Shift Start" required error={errors.shiftStart?.message}>
              {(p) => <Controller control={control} name="shiftStart" render={({ field }) => <SelectInput {...p} value={field.value} onChange={field.onChange} options={TIMES} />} />}
            </FormField>
            <FormField label="Default Shift End" required error={errors.shiftEnd?.message}>
              {(p) => <Controller control={control} name="shiftEnd" render={({ field }) => <SelectInput {...p} value={field.value} onChange={field.onChange} options={TIMES} />} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Late After (min)" error={errors.graceMinutes?.message} help="Grace after shift start.">
              {(p) => <Input {...p} {...register("graceMinutes")} inputMode="numeric" className="tabular-nums" />}
            </FormField>
            <FormField label="Half Day Below (min)" error={errors.halfDayMinutes?.message} help="Worked time; 0 turns it off.">
              {(p) => <Input {...p} {...register("halfDayMinutes")} inputMode="numeric" className="tabular-nums" />}
            </FormField>
            <FormField label="Overtime After (min)" error={errors.overtimeAfterMinutes?.message} help="Beyond the shift length.">
              {(p) => <Input {...p} {...register("overtimeAfterMinutes")} inputMode="numeric" className="tabular-nums" />}
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Self Check-In</CardTitle>
          <CardDescription>What staff must show when they check in from their phone.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <Controller
            control={control}
            name="requireQr"
            render={({ field }) => (
              <label className="flex items-start justify-between gap-4 text-sm">
                <span>
                  <span className="block font-medium">Garage QR Code</span>
                  <span className="text-muted-foreground">Scan the poster at the entrance, or type the code under it.</span>
                </span>
                <Switch aria-label="Require the garage QR code" checked={Boolean(field.value)} onCheckedChange={(on) => field.onChange(Boolean(on))} />
              </label>
            )}
          />
          <Controller
            control={control}
            name="requireLocation"
            render={({ field }) => (
              <label className="flex items-start justify-between gap-4 text-sm">
                <span>
                  <span className="block font-medium">Location</span>
                  <span className="text-muted-foreground">The phone must be within the radius of the garage. Only the distance is kept.</span>
                </span>
                <Switch aria-label="Require location" checked={Boolean(field.value)} onCheckedChange={(on) => field.onChange(Boolean(on))} />
              </label>
            )}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Latitude" error={errors.latitude?.message}>
              {(p) => <Input {...p} {...register("latitude")} inputMode="decimal" className="tabular-nums" placeholder="18.559800" />}
            </FormField>
            <FormField label="Longitude" error={errors.longitude?.message}>
              {(p) => <Input {...p} {...register("longitude")} inputMode="decimal" className="tabular-nums" placeholder="73.779700" />}
            </FormField>
            <FormField label="Radius (m)" error={errors.radiusM?.message}>
              {(p) => <Input {...p} {...register("radiusM")} inputMode="numeric" className="tabular-nums" />}
            </FormField>
          </div>
          <div>
            <Button type="button" variant="outline" onClick={fillLocation}>
              Use This Device&apos;s Location
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Leave Quota</CardTitle>
          <CardDescription>Days per person per calendar year. Unpaid leave has no quota.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          {PAID_LEAVE_TYPES.map((t) => (
            <FormField key={t} label={LEAVE_TYPE_LABELS[t]} error={errors.leaveQuota?.[t]?.message}>
              {(p) => <Input {...p} {...register(`leaveQuota.${t}`)} inputMode="numeric" className="tabular-nums" />}
            </FormField>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending || !formState.isDirty}>
          {pending ? "Saving…" : "Save Rules"}
        </Button>
      </div>
      {unsaved.dialog}
    </form>
  );
}
