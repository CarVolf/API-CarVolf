"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import { PointsInput } from "@/components/forms/points-input";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Checkbox } from "@bms-carvolf/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { Textarea } from "@bms-carvolf/ui/textarea";
import { PLATFORM_AREAS, type PlatformArea } from "@bms-carvolf/config/modules";
import { formatRateBp, documentSettingsSchema, type DocumentSettings, type DocumentSettingsInput } from "@bms-carvolf/core/features/settings/settings-schemas";
import type { ActionResult } from "@bms-carvolf/core/lib/action";
import { formatNumber } from "@bms-carvolf/utils/format";
import { deleteConsoleRole, saveConsoleRole, saveDocumentDefaults, saveTaxDefaults } from "@bms-carvolf/core/features/platform/console-settings/actions";
import { consoleRoleSchema, TAX_RATE_OPTIONS, taxDefaultsSchema, type ConsoleRoleInput, type NameListInput, type TaxDefault, type TaxDefaultsInput } from "@bms-carvolf/core/features/platform/console-settings/schemas";

/** Run a save, show the result, refresh. Field errors go back to the form. */
function useSaver() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run(action: () => Promise<ActionResult<unknown>>, onDone?: () => void, onErrors?: (e: Record<string, string[]>) => void) {
    start(async () => {
      const r = await action();
      if (!r.ok) {
        if (r.fieldErrors) onErrors?.(r.fieldErrors);
        toast.error(r.message);
        return;
      }
      toast.success(r.message ?? "Saved.");
      onDone?.();
      router.refresh();
    });
  }
  return { pending, run };
}

/** A list edited one name per row (departments, payment methods). */
export function NameListCard({
  title,
  description,
  items,
  noun,
  max,
  placeholder,
  save,
}: {
  title: string;
  description: string;
  items: string[];
  noun: string;
  max: number;
  placeholder: string;
  save: (input: NameListInput) => Promise<ActionResult>;
}) {
  const form = useForm<NameListInput>({ defaultValues: { items: items.join("\n") } });
  const { pending, run } = useSaver();
  const unsaved = useUnsavedChanges(form.formState.isDirty && !pending);
  const capital = noun.charAt(0).toUpperCase() + noun.slice(1);
  return (
    <Card className="max-w-[720px]">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) =>
            run(
              () => save(v),
              () => form.reset(v),
              (e) => form.setError("items", { message: e.items?.[0] }),
            ),
          )}
        >
          <FormField label={title} hideLabel error={form.formState.errors.items?.message}>
            {(p) => (
              <Controller
                control={form.control}
                name="items"
                render={({ field }) => (
                  <PointsInput {...p} label={capital} value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder={placeholder} addLabel={`Add ${capital}`} maxPoints={max} />
                )}
              />
            )}
          </FormField>
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !form.formState.isDirty}>
              {pending ? "Saving…" : `Save ${title}`}
            </Button>
          </div>
          {unsaved.dialog}
        </form>
      </CardContent>
    </Card>
  );
}

// ---------- Roles ----------

export type RoleRow = { id: string; name: string; description: string | null; areas: PlatformArea[]; admins: number };

export function RolesCard({ rows }: { rows: RoleRow[] }) {
  const [editing, setEditing] = useState<RoleRow | "new" | null>(null);
  const [removing, setRemoving] = useState<RoleRow | null>(null);
  const { pending, run } = useSaver();
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-4">
        <CardTitle>Console Roles</CardTitle>
        <CardDescription>Named sets of console areas for Admins. Pick one on Admin Users; editing a role updates every Admin who has it.</CardDescription>
        <CardAction>
          <Button onClick={() => setEditing("new")}>
            <Plus />
            Add Role
          </Button>
        </CardAction>
      </CardHeader>
      {rows.length === 0 ? (
        <div className="border-t border-border">
          <EmptyState icon={ShieldCheck} title="No console roles yet" description="Add a role like Support or Onboarding with the areas it opens." />
        </div>
      ) : (
        <Table label="Console roles">
          <TableHeader>
            <TableRow className="border-t">
              <TableHead>Role</TableHead>
              <TableHead>Areas</TableHead>
              <TableHead className="text-right">Admins</TableHead>
              <TableHead className="w-40">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="block text-sm font-medium">{r.name}</span>
                  {r.description && <span className="block text-xs text-muted-foreground">{r.description}</span>}
                </TableCell>
                <TableCell className="text-sm whitespace-normal">{PLATFORM_AREAS.filter((a) => r.areas.includes(a.key)).map((a) => a.label).join(", ")}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.admins)}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${r.name}`} onClick={() => setRemoving(r)}>
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <PresenceFor value={editing}>{(row, o) => <RoleDialog row={row === "new" ? null : row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <PresenceFor value={removing}>
        {(row, o) => (
          <Dialog open={o} onOpenChange={(v) => !v && setRemoving(null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Delete {row.name}?</DialogTitle>
                <DialogDescription>
                  {row.admins ? `${formatNumber(row.admins)} ${row.admins === 1 ? "Admin keeps" : "Admins keep"} the areas they have now, ticked one by one.` : "No Admin has this role."} This can&apos;t be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
                <Button variant="destructive" disabled={pending} onClick={() => run(() => deleteConsoleRole(row.id), () => setRemoving(null))}>
                  {pending ? "Deleting…" : "Delete Role"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </PresenceFor>
    </Card>
  );
}

function RoleDialog({ row, open, onClose }: { row: RoleRow | null; open: boolean; onClose: () => void }) {
  const form = useForm<ConsoleRoleInput>({
    resolver: zodResolver(consoleRoleSchema, undefined, { raw: true }) as never,
    defaultValues: { name: row?.name ?? "", description: row?.description ?? "", areas: row?.areas ?? [] },
  });
  const { pending, run } = useSaver();
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row ? `Edit ${row.name}` : "Add Console Role"}</DialogTitle>
          <DialogDescription>{row?.admins ? `${formatNumber(row.admins)} ${row.admins === 1 ? "Admin has" : "Admins have"} this role; saving updates their areas.` : "Admins with this role open only the areas ticked."}</DialogDescription>
        </DialogHeader>
        <form
          id="console-role-form"
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) =>
            run(
              () => saveConsoleRole(row?.id ?? null, v),
              onClose,
              (errs) => Object.entries(errs).forEach(([k, m]) => form.setError(k as keyof ConsoleRoleInput, { message: m[0] })),
            ),
          )}
        >
          <FormField label="Name" required error={e.name?.message}>
            {(p) => <Input {...p} {...form.register("name")} placeholder="Support" autoComplete="off" />}
          </FormField>
          <FormField label="Description" error={e.description?.message}>
            {(p) => <Textarea {...p} {...form.register("description")} rows={2} placeholder="Helps garages with sign-in and billing questions." />}
          </FormField>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Areas</legend>
            <Controller
              control={form.control}
              name="areas"
              render={({ field }) => (
                <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  {PLATFORM_AREAS.filter((a) => a.key !== "admins").map((a) => (
                    <label key={a.key} className="flex min-h-10 items-center gap-2 text-sm">
                      <Checkbox
                        checked={(field.value ?? []).includes(a.key)}
                        onCheckedChange={(v) => {
                          const set = new Set(field.value ?? []);
                          if (v) set.add(a.key);
                          else set.delete(a.key);
                          field.onChange(PLATFORM_AREAS.map((x) => x.key).filter((k) => set.has(k)));
                        }}
                      />
                      {a.label}
                    </label>
                  ))}
                </div>
              )}
            />
            {e.areas?.message && <p className="text-sm text-destructive">{e.areas.message}</p>}
            <p className="text-xs text-muted-foreground">Admin Users stays with Super Admins.</p>
          </fieldset>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button type="submit" form="console-role-form" disabled={pending}>
            {pending ? "Saving…" : row ? "Save Role" : "Add Role"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Document terms ----------

export function DocumentTermsCard({ defaults }: { defaults: DocumentSettings }) {
  const form = useForm<DocumentSettingsInput>({ resolver: zodResolver(documentSettingsSchema, undefined, { raw: true }) as never, defaultValues: defaults });
  const { pending, run } = useSaver();
  const unsaved = useUnsavedChanges(form.formState.isDirty && !pending);
  const e = form.formState.errors;
  return (
    <Card className="max-w-[720px]">
      <CardHeader>
        <CardTitle>Document Terms</CardTitle>
        <CardDescription>Used by every garage that hasn&apos;t saved its own terms.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit((v) =>
            run(
              () => saveDocumentDefaults(v),
              () => form.reset(v),
              (errs) => Object.entries(errs).forEach(([k, m]) => form.setError(k as keyof DocumentSettingsInput, { message: m[0] })),
            ),
          )}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Estimate Validity (Days)" required error={e.estimateValidityDays?.message} help="Estimates expire after this many days.">
              {(p) => <Input {...p} {...form.register("estimateValidityDays")} type="number" inputMode="numeric" min={1} max={90} className="tabular-nums" />}
            </FormField>
            <FormField label="Gate Pass OTP Validity (Minutes)" required error={e.gatePassOtpMinutes?.message}>
              {(p) => <Input {...p} {...form.register("gatePassOtpMinutes")} type="number" inputMode="numeric" min={5} max={240} className="tabular-nums" />}
            </FormField>
          </div>
          <FormField label="Invoice Terms" error={e.invoiceTerms?.message} help="Printed at the bottom of every tax invoice.">
            {(p) => <Textarea {...p} {...form.register("invoiceTerms")} rows={4} placeholder="Goods once sold will not be taken back." />}
          </FormField>
          <FormField label="Estimate Terms" error={e.estimateTerms?.message}>
            {(p) => <Textarea {...p} {...form.register("estimateTerms")} rows={4} placeholder="Prices may change if more faults are found during repair." />}
          </FormField>
          <FormField label="Footer Line" error={e.footerLine?.message} help="One line under the totals on estimates and invoices.">
            {(p) => <Input {...p} {...form.register("footerLine")} placeholder="Thank you for servicing with us." />}
          </FormField>
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !form.formState.isDirty}>
              {pending ? "Saving…" : "Save Document Terms"}
            </Button>
          </div>
          {unsaved.dialog}
        </form>
      </CardContent>
    </Card>
  );
}

// ---------- Default tax rates ----------

const RATE_OPTIONS = TAX_RATE_OPTIONS.map((r) => ({ value: String(r), label: formatRateBp(r) }));

export function TaxDefaultsCard({ rates }: { rates: TaxDefault[] }) {
  const form = useForm<TaxDefaultsInput>({
    resolver: zodResolver(taxDefaultsSchema, undefined, { raw: true }) as never,
    defaultValues: { rates: rates.map((r) => ({ category: r.category, hsnSac: r.hsnSac ?? "", rate: String(r.rate) as never, isDefault: r.isDefault })) },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "rates" });
  const { pending, run } = useSaver();
  const unsaved = useUnsavedChanges(form.formState.isDirty && !pending);
  const rowErrors = form.formState.errors.rates;
  const listError = (rowErrors as { root?: { message?: string }; message?: string } | undefined)?.root?.message ?? (rowErrors as { message?: string } | undefined)?.message;
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-4">
        <CardTitle>Default Tax Rates</CardTitle>
        <CardDescription>GST categories every new garage starts with. Existing garages keep their own.</CardDescription>
      </CardHeader>
      <form
        method="post"
        noValidate
        onSubmit={form.handleSubmit((v) => run(() => saveTaxDefaults(v), () => form.reset(v)))}
      >
        <Table label="Default tax rates">
          <TableHeader>
            <TableRow className="border-t">
              <TableHead>Category</TableHead>
              <TableHead className="w-36">HSN/SAC</TableHead>
              <TableHead className="w-36">GST Rate</TableHead>
              <TableHead className="w-24 text-center">Default</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Remove</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map((f, i) => (
              <TableRow key={f.id}>
                <TableCell>
                  <Input aria-label={`Category ${i + 1}`} aria-invalid={rowErrors?.[i]?.category ? true : undefined} {...form.register(`rates.${i}.category`)} placeholder="Spare Parts" />
                  {rowErrors?.[i]?.category && <p className="mt-1 text-xs text-destructive">{rowErrors[i]!.category!.message}</p>}
                </TableCell>
                <TableCell>
                  <Input aria-label={`HSN/SAC ${i + 1}`} {...form.register(`rates.${i}.hsnSac`)} inputMode="numeric" maxLength={8} className="font-mono" placeholder="8708" />
                  {rowErrors?.[i]?.hsnSac && <p className="mt-1 text-xs text-destructive">{rowErrors[i]!.hsnSac!.message}</p>}
                </TableCell>
                <TableCell>
                  <FormSelect aria-label={`GST rate ${i + 1}`} control={form.control} name={`rates.${i}.rate`} options={RATE_OPTIONS} />
                </TableCell>
                <TableCell className="text-center">
                  <Controller
                    control={form.control}
                    name={`rates.${i}.isDefault`}
                    render={({ field }) => (
                      <Checkbox
                        aria-label={`Default category ${i + 1}`}
                        checked={Boolean(field.value)}
                        onCheckedChange={(v) => {
                          if (!v) return;
                          fields.forEach((_, j) => form.setValue(`rates.${j}.isDefault`, j === i, { shouldDirty: true }));
                        }}
                      />
                    )}
                  />
                </TableCell>
                <TableCell>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove category ${i + 1}`} disabled={fields.length === 1} onClick={() => remove(i)}>
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
          <Button type="button" variant="outline" size="sm" onClick={() => append({ category: "", hsnSac: "", rate: "1800" as never, isDefault: false })}>
            <Plus />
            Add Category
          </Button>
          <div className="flex items-center gap-3">
            {listError && <p className="text-sm text-destructive">{listError}</p>}
            <Button type="submit" disabled={pending || !form.formState.isDirty}>
              {pending ? "Saving…" : "Save Tax Rates"}
            </Button>
          </div>
        </div>
        {unsaved.dialog}
      </form>
    </Card>
  );
}
