"use client";

import { useEffect, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { ComboboxInput, FormCombobox, FormDatePicker, FormSelect } from "@/components/forms/fields";
import { createStaff, updateStaff } from "./actions";
import type { StaffFormOptions } from "./queries";
import { EMPLOYMENT_TYPE_LABELS, EMPLOYMENT_TYPES, STAFF_STATUS_LABELS, STAFF_STATUSES, staffSchema, type LoginLink, type StaffInput } from "./schemas";

export type StaffFormRights = {
  /** Staff settings right: salary, role changes, login access. */
  settings: boolean;
  /** Roles this person may assign (all with settings; otherwise roles within their own rights). */
  assignableRoleIds: string[];
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: StaffFormOptions;
  rights: StaffFormRights;
  /** Edit mode when set. */
  staffId?: string;
  defaults?: Partial<StaffInput>;
  /** The email is their sign-in ID once a login is linked. */
  emailLocked?: boolean;
  onCreated?: (result: { id: string; code: string; name: string; login?: LoginLink }) => void;
};

/** The garage's departments, plus the staff member's current one if it's no longer on the list. */
function departmentOptions(list: string[], current: string | undefined) {
  const all = current && !list.some((d) => d.toLowerCase() === current.toLowerCase()) ? [current, ...list] : list;
  return all.map((d) => ({ value: d, label: d }));
}

export function StaffForm({ open, onOpenChange, options, rights, staffId, defaults, emailLocked, onCreated }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const primary = options.branches.find((b) => b.isPrimary) ?? options.branches[0];
  const form = useForm<StaffInput>({
    // raw: submit the user's input; the server action parses (and transforms) it once.
    resolver: zodResolver(staffSchema, undefined, { raw: true }) as never,
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      roleId: "",
      branchIds: primary ? [primary.id] : [],
      homeBranchId: primary?.id ?? "",
      employmentType: "full_time",
      isDriver: false,
      skills: "",
      salary: "",
      status: "active",
      giveLogin: false,
      ...defaults,
    },
  });
  const { register, handleSubmit, setError, control, setValue, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const branchIds = useWatch({ control, name: "branchIds" }) ?? [];
  const homeBranchId = useWatch({ control, name: "homeBranchId" });
  const giveLogin = useWatch({ control, name: "giveLogin" });
  const currentRoleId = defaults?.roleId;
  const roleLocked = Boolean(staffId) && !rights.settings;
  const roles = options.roles.filter((r) => rights.assignableRoleIds.includes(r.id) || r.id === currentRoleId);
  const roleOptions = roles.map((r) => ({ value: r.id, label: r.name }));
  const managerOptions = options.managers
    .filter((m) => m.id !== staffId)
    .map((m) => ({ value: m.id, label: `${m.name} · ${m.employeeCode}` }));
  const branchKey = branchIds.join(",");
  const homeBranchOptions = useMemo(
    () => options.branches.filter((b) => branchKey.split(",").includes(b.id)).map((b) => ({ value: b.id, label: b.name })),
    [options.branches, branchKey],
  );

  // Home branch must be one of the ticked branches.
  useEffect(() => {
    const ticked = branchKey ? branchKey.split(",") : [];
    if (!ticked.includes(homeBranchId ?? "")) setValue("homeBranchId", ticked[0] ?? "");
  }, [branchKey, homeBranchId, setValue]);

  function submit(values: StaffInput) {
    startTransition(async () => {
      const result = staffId ? await updateStaff(staffId, values) : await createStaff(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as keyof StaffInput, { message: messages[0] });
        }
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onOpenChange(false);
      if (!staffId && "code" in result.data) {
        const created = result.data as { id: string; code: string; login?: LoginLink };
        if (onCreated) onCreated({ ...created, name: values.name });
        else router.push(`/staff/${created.id}`);
      } else router.refresh();
    });
  }

  function toggleBranch(id: string, on: boolean) {
    const next = on ? [...new Set([...branchIds, id])] : branchIds.filter((b) => b !== id);
    setValue("branchIds", next, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>{staffId ? "Edit Staff" : "Add Staff"}</SheetTitle>
          <SheetDescription>{staffId ? "Employee code stays the same." : "Employee code is assigned automatically."}</SheetDescription>
        </SheetHeader>
        <form id="staff-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <FormField label="Full Name" required error={errors.name?.message}>
            {(p) => <Input {...p} {...register("name")} autoComplete="off" />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Mobile" required error={errors.phone?.message} help="10 digits; +91 added automatically.">
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" placeholder="98290 12345" />}
            </FormField>
            <FormField
              label="Email"
              required={Boolean(giveLogin)}
              error={errors.email?.message}
              help={emailLocked ? "Sign-in ID; can't be changed here." : "Needed for login access."}
            >
              {(p) => <Input {...p} {...register("email")} type="email" autoComplete="off" readOnly={emailLocked} />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Role" required error={errors.roleId?.message} help={roleLocked ? "Changing a role needs the staff settings right." : undefined}>
              {(p) =>
                roleLocked ? (
                  <Input {...p} readOnly value={options.roles.find((r) => r.id === currentRoleId)?.name ?? "No role"} />
                ) : (
                  <FormSelect {...p} control={control} name="roleId" options={roleOptions} placeholder="Select role" />
                )
              }
            </FormField>
            <FormField label="Status" required error={errors.status?.message}>
              {(p) => (
                <FormSelect
                  {...p}
                  control={control}
                  name="status"
                  options={STAFF_STATUSES.map((s) => ({ value: s, label: STAFF_STATUS_LABELS[s] }))}
                />
              )}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Designation" error={errors.designation?.message}>
              {(p) => <Input {...p} {...register("designation")} placeholder="Sr. Technician" />}
            </FormField>
            <FormField label="Department" error={errors.department?.message} help="From Settings → Departments, or type a new one.">
              {(p) => (
                <Controller
                  control={control}
                  name="department"
                  render={({ field }) => (
                    <ComboboxInput
                      {...p}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      onCreate={(text) => field.onChange(text)}
                      options={departmentOptions(options.departments, field.value)}
                      placeholder="Mechanical"
                      emptyText="No department by that name."
                    />
                  )}
                />
              )}
            </FormField>
          </div>

          <FormField label="Branches" required error={errors.branchIds?.message}>
            {(p) => (
              <div id={p.id} aria-describedby={p["aria-describedby"]} className="flex flex-col gap-2 rounded-md border border-border p-3">
                {options.branches.map((b) => (
                  <label key={b.id} className="flex items-center gap-2 text-sm">
                    <Checkbox aria-label={`${b.name} branch`} checked={branchIds.includes(b.id)} onCheckedChange={(on) => toggleBranch(b.id, Boolean(on))} />
                    {b.name}
                    <span className="font-mono text-xs text-muted-foreground">{b.code}</span>
                  </label>
                ))}
              </div>
            )}
          </FormField>
          <FormField label="Home Branch" required error={errors.homeBranchId?.message} help="Opens by default after sign-in.">
            {(p) => (
              <FormSelect {...p} control={control} name="homeBranchId" options={homeBranchOptions} placeholder="Select home branch" />
            )}
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Joining Date" error={errors.joiningDate?.message}>
              {(p) => <FormDatePicker {...p} control={control} name="joiningDate" fromYear={1980} />}
            </FormField>
            <FormField label="Employment Type" required error={errors.employmentType?.message}>
              {(p) => (
                <FormSelect
                  {...p}
                  control={control}
                  name="employmentType"
                  options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: EMPLOYMENT_TYPE_LABELS[t] }))}
                />
              )}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Shift" error={errors.shift?.message}>
              {(p) => <Input {...p} {...register("shift")} placeholder="9:00 AM – 6:00 PM" />}
            </FormField>
            <FormField label="Reporting Manager" error={errors.reportingToId?.message}>
              {(p) => (
                <FormCombobox {...p} control={control} name="reportingToId" options={managerOptions} placeholder="None" emptyText="No staff match." />
              )}
            </FormField>
          </div>
          <FormField label="Skills" help="Comma separated, e.g. AC repair, wheel alignment" error={errors.skills?.message}>
            {(p) => <Input {...p} {...register("skills")} />}
          </FormField>
          <Controller
            control={control}
            name="isDriver"
            render={({ field }) => (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox aria-label="Mark as Driver" checked={Boolean(field.value)} onCheckedChange={(on) => field.onChange(Boolean(on))} />
                Mark as Driver
                <span className="text-muted-foreground">for pick-up and drop assignments</span>
              </label>
            )}
          />

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium text-foreground">Emergency Contact</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Name" error={errors.emergencyName?.message}>
                {(p) => <Input {...p} {...register("emergencyName")} />}
              </FormField>
              <FormField label="Phone" error={errors.emergencyPhone?.message}>
                {(p) => <Input {...p} {...register("emergencyPhone")} inputMode="tel" />}
              </FormField>
              <FormField label="Relation" error={errors.emergencyRelation?.message}>
                {(p) => <Input {...p} {...register("emergencyRelation")} placeholder="Spouse" />}
              </FormField>
            </div>
          </fieldset>

          {rights.settings && (
            <FormField label="Monthly Salary (₹)" error={errors.salary?.message} help="Visible only to people with the staff settings right.">
              {(p) => <Input {...p} {...register("salary")} inputMode="decimal" className="tabular-nums" placeholder="25000" />}
            </FormField>
          )}

          {!staffId && rights.settings && (
            <Controller
              control={control}
              name="giveLogin"
              render={({ field }) => (
                <label className="flex items-start gap-2 rounded-md border border-border p-3 text-sm">
                  <Checkbox aria-label="Give Login Access" className="mt-0.5" checked={Boolean(field.value)} onCheckedChange={(on) => field.onChange(Boolean(on))} />
                  <span>
                    <span className="block text-sm font-medium">Give Login Access</span>
                    <span className="text-muted-foreground">We email them a one-time link to set a password, and show it to you to send yourself if needed.</span>
                  </span>
                </label>
              )}
            />
          )}
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" disabled={pending}>
            {pending ? "Saving…" : staffId ? "Save Changes" : "Add Staff"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
