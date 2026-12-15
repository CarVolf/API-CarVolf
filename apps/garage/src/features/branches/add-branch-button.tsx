"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Input } from "@bms-carvolf/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@bms-carvolf/ui/sheet";
import { FormCombobox, FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import type { LocationOptions } from "@bms-carvolf/core/features/master/locations";
import { createBranch } from "@bms-carvolf/core/features/branches/actions";
import { BRANCH_TYPE_OPTIONS, useCityReset } from "./form-options";
import { newBranchSchema, type NewBranchInput } from "@bms-carvolf/core/features/branches/schemas";
import { Presence } from "@bms-carvolf/ui/presence";

/** "Add Branch": disabled with the plan's limit once it is reached. */
export function AddBranchButton({ locations, allowance }: { locations: LocationOptions; allowance: { max: number | null; canAdd: boolean } }) {
  const [open, setOpen] = useState(false);
  if (!allowance.canAdd) {
    return (
      // The limit note sits beside the button so it stays centred on the tabs line.
      <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground">
          Your plan allows {allowance.max} branch{allowance.max === 1 ? "" : "es"}.
        </span>
        <Button disabled>
          <Plus />
          Add Branch
        </Button>
      </div>
    );
  }
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Add Branch
      </Button>
      <Presence open={open}>{(o) => <NewBranchSheet open={o} onOpenChange={setOpen} locations={locations} />}</Presence>
    </>
  );
}

function NewBranchSheet({ open, onOpenChange, locations }: { open: boolean; onOpenChange: (o: boolean) => void; locations: LocationOptions }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<NewBranchInput>({
    resolver: zodResolver(newBranchSchema, undefined, { raw: true }) as never,
    defaultValues: { name: "", code: "", type: "Workshop", phone: "", email: "", stateId: "", cityId: "" },
  });
  const { register, handleSubmit, setError, setValue, control, formState } = form;
  const errors = formState.errors;
  const unsaved = useUnsavedChanges(open && formState.isDirty && !pending);
  const close = unsaved.guardOpenChange(onOpenChange);
  const stateId = useWatch({ control, name: "stateId" });
  const stateOptions = useMemo(() => locations.states.map((st) => ({ value: st.id, label: st.name })), [locations.states]);
  const cityOptions = useMemo(
    () => locations.cities.filter((c) => c.stateId === stateId).map((c) => ({ value: c.id, label: c.name })),
    [locations.cities, stateId],
  );
  useCityReset(stateId, () => setValue("cityId", ""));

  function submit(values: NewBranchInput) {
    startTransition(async () => {
      const result = await createBranch(values);
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) setError(field as keyof NewBranchInput, { message: messages[0] });
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      onOpenChange(false);
      router.push(`/branches/${result.data.id}`);
    });
  }

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto [--sheet-width:720px]">
        <SheetHeader>
          <SheetTitle>Add Branch</SheetTitle>
          <SheetDescription>Address, GSTIN, bays and hours are added on the branch page.</SheetDescription>
        </SheetHeader>
        <form id="new-branch-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-5 px-6 pb-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <FormField label="Branch Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} placeholder="Malviya Nagar Workshop" />}
            </FormField>
            <FormField label="Code" required error={errors.code?.message}>
              {(p) => <Input {...p} {...register("code")} className="font-mono uppercase" maxLength={12} placeholder="JPR-02" />}
            </FormField>
          </div>
          <FormField label="Branch Type" error={errors.type?.message}>
            {(p) => <FormSelect {...p} control={control} name="type" options={BRANCH_TYPE_OPTIONS} />}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Phone" error={errors.phone?.message}>
              {(p) => <Input {...p} {...register("phone")} inputMode="tel" />}
            </FormField>
            <FormField label="Email" error={errors.email?.message}>
              {(p) => <Input {...p} {...register("email")} type="email" />}
            </FormField>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="State" error={errors.stateId?.message}>
              {(p) => <FormCombobox {...p} control={control} name="stateId" options={stateOptions} placeholder="Search state" />}
            </FormField>
            <FormField label="City" error={errors.cityId?.message}>
              {(p) => (
                <FormCombobox
                  {...p}
                  control={control}
                  name="cityId"
                  options={cityOptions}
                  disabled={!stateId}
                  placeholder={stateId ? "Search city" : "Choose a state first"}
                />
              )}
            </FormField>
          </div>
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button type="submit" form="new-branch-form" disabled={pending}>
            {pending ? "Saving…" : "Add Branch"}
          </Button>
        </SheetFooter>
        {unsaved.dialog}
      </SheetContent>
    </Sheet>
  );
}
