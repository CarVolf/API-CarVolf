"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Switch } from "@bms-carvolf/ui/switch";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { saveInventorySettings } from "@bms-carvolf/core/features/settings/actions";
import { inventorySettingsSchema, type InventorySettings } from "@bms-carvolf/core/features/settings/settings-schemas";

export function InventoryForm({ defaults, canEdit }: { defaults: InventorySettings; canEdit: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<InventorySettings>({
    resolver: zodResolver(inventorySettingsSchema) as never,
    defaultValues: defaults,
  });
  const { handleSubmit, control, formState } = form;
  const unsaved = useUnsavedChanges(formState.isDirty && !pending);
  const values = useWatch({ control }) as InventorySettings;

  function submit(v: InventorySettings) {
    startTransition(async () => {
      const result = await saveInventorySettings(v);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      form.reset(v);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={handleSubmit(submit)} className="flex max-w-[720px] flex-col gap-4" noValidate>
      {formState.isDirty && (
        <p className="text-sm text-muted-foreground">
          {values.trackQuantity
            ? "After saving, record what you have with Adjust Stock. Open job cards reserve from it; parts not in stock go pending until received."
            : "Turning this off releases stock held for open job cards. Quantities recorded so far are kept and come back if you turn it on again."}
        </p>
      )}
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        <Controller
          control={control}
          name="trackQuantity"
          render={({ field }) => (
            <label className="flex items-center justify-between gap-4 p-4">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">Track Stock Quantity</span>
                <span className="block text-sm text-muted-foreground">
                  {values.trackQuantity
                    ? "Stock is counted: job cards reserve and issue parts, counter sales need stock, and quantities show in Inventory and reports."
                    : "Stock isn\u2019t counted. Mark each part In Stock or Out of Stock in Inventory; job cards and counter sales never wait for stock."}
                </span>
              </span>
              <Switch checked={field.value} onCheckedChange={field.onChange} disabled={!canEdit} aria-label="Track Stock Quantity" />
            </label>
          )}
        />
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save Inventory Settings"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </form>
  );
}
