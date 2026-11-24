"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/forms/form-field";
import { PointsInput } from "@/components/forms/points-input";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { saveDepartments } from "./actions";
import { MAX_DEPARTMENTS, type DepartmentsInput } from "./settings-schemas";

/** Settings → Departments: the list the staff form offers. One per row. */
export function DepartmentsForm({ departments, canEdit }: { departments: string[]; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<DepartmentsInput>({ defaultValues: { departments: departments.join("\n") } });
  const { handleSubmit, control, setError, formState, reset } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);

  function submit(values: DepartmentsInput) {
    startTransition(async () => {
      const r = await saveDepartments(values);
      if (!r.ok) {
        setError("departments", { message: r.fieldErrors?.departments?.[0] ?? r.message });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      reset(values);
      router.refresh();
    });
  }

  return (
    <Card className="max-w-[720px]">
      <CardHeader>
        <CardTitle>Departments</CardTitle>
        <CardDescription>Offered when you add or edit staff. Staff keep their department if you remove it here.</CardDescription>
      </CardHeader>
      <CardContent>
        <form method="post" noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
          <fieldset disabled={!canEdit} className="contents">
            <FormField label="Departments" hideLabel error={formState.errors.departments?.message}>
              {(p) => (
                <Controller
                  control={control}
                  name="departments"
                  render={({ field }) => (
                    <PointsInput {...p} label="Department" value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder="Mechanical" addLabel="Add Department" maxPoints={MAX_DEPARTMENTS} />
                  )}
                />
              )}
            </FormField>
          </fieldset>
          {canEdit && (
            <div className="flex justify-end">
              <Button type="submit" disabled={pending || !formState.isDirty}>
                {pending ? "Saving…" : "Save Departments"}
              </Button>
            </div>
          )}
          {unsaved.dialog}
        </form>
      </CardContent>
    </Card>
  );
}
