"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Palette } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@bms-carvolf/ui/field";
import { Input } from "@bms-carvolf/ui/input";
import { cn } from "@bms-carvolf/ui/utils";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { setGarageBrandColor } from "@bms-carvolf/core/features/platform/garages/brand-color-actions";
import { BRAND_COLOR_NEEDS_ACTIVE, BRAND_COLOR_PATTERN } from "@bms-carvolf/core/features/garage-profile/brand-color";

/**
 * Brand Colour on a garage's console page, for Super Admins only (the garage can't set its own).
 * The staff app uses it in place of CarVolf blue for buttons, the selected tab, links and focus,
 * while the subscription is active. setGarageBrandColor checks the same rules on the server.
 */
export function BrandColorForm({ garageId, saved, allowed }: { garageId: string; saved: string | null; allowed: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(saved ?? "");
  const [error, setError] = useState<string | null>(null);
  const trimmed = value.trim();
  const valid = BRAND_COLOR_PATTERN.test(trimmed);
  const dirty = trimmed.toUpperCase() !== (saved ?? "");
  const editable = allowed && !pending;
  useUnsavedChanges(dirty && !pending);

  function save(next: string | null) {
    setError(null);
    startTransition(async () => {
      const result = await setGarageBrandColor(garageId, { brandColor: next });
      if (!result.ok) {
        const message = result.fieldErrors?.brandColor?.[0] ?? result.message;
        setError(message);
        return;
      }
      toast.success(result.message);
      setValue(result.data.brandColor ?? "");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5">
          <Palette className="size-5 text-primary" aria-hidden />
          Brand Colour
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) {
              setError("Enter a colour as # and six hex digits, like #E11D48.");
              return;
            }
            save(trimmed);
          }}
        >
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="brand-color">Primary Colour</FieldLabel>
            <div className="flex items-center gap-3">
              <label
                className={cn("relative size-10 shrink-0 overflow-hidden rounded-control border border-border", !valid && "bg-primary", editable && "cursor-pointer")}
                style={valid ? { backgroundColor: trimmed } : undefined}
                title={valid ? trimmed.toUpperCase() : "CarVolf default"}
              >
                <span className="sr-only">Pick Colour</span>
                <input
                  type="color"
                  className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                  value={valid ? trimmed.toLowerCase() : "#000000"}
                  disabled={!editable}
                  onChange={(e) => {
                    setValue(e.target.value.toUpperCase());
                    setError(null);
                  }}
                />
              </label>
              <Input
                id="brand-color"
                name="brandColor"
                className="max-w-40 font-mono"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                maxLength={7}
                placeholder="CarVolf Default"
                value={value}
                disabled={!editable}
                aria-invalid={error ? true : undefined}
                aria-describedby="brand-color-help"
                onChange={(e) => {
                  setValue(e.target.value.toUpperCase());
                  setError(null);
                }}
              />
            </div>
            <FieldDescription id="brand-color-help">
              {allowed
                ? "This garage's staff phones use it for buttons, the selected tab, links and focus. Status colours stay the same."
                : saved
                  ? `${BRAND_COLOR_NEEDS_ACTIVE} Staff phones use the CarVolf default until the plan is active again.`
                  : BRAND_COLOR_NEEDS_ACTIVE}
            </FieldDescription>
            <FieldError>{error}</FieldError>
          </Field>
          <div className="flex gap-2">
            <Button type="submit" variant="outline" disabled={!editable || !dirty || !trimmed}>
              Save Colour
            </Button>
            <Button type="button" variant="ghost" disabled={pending || !saved} onClick={() => save(null)}>
              Reset to Default
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
