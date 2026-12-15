"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Input } from "@bms-carvolf/ui/input";
import { FormField } from "@/components/forms/form-field";
import { DatePickerInput } from "@/components/forms/fields";
import { formatDate } from "@bms-carvolf/utils/format";
import { addHoliday, removeHoliday } from "@bms-carvolf/core/features/attendance/actions";
import type { Holiday } from "@bms-carvolf/core/features/attendance/queries";

/** The year's holidays: add one, remove one. */
export function HolidaysCard({ holidays, year, today }: { holidays: Holiday[]; year: number; today: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<{ day?: string; name?: string }>({});

  function add(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await addHoliday({ day, name });
      if (!r.ok) {
        setErrors({ day: r.fieldErrors?.day?.[0], name: r.fieldErrors?.name?.[0] });
        if (!r.fieldErrors) toast.error(r.message);
        return;
      }
      toast.success(r.message);
      setDay("");
      setName("");
      setErrors({});
      router.refresh();
    });
  }

  function remove(h: Holiday) {
    startTransition(async () => {
      const r = await removeHoliday(h.id);
      if (!r.ok) return void toast.error(r.message);
      toast.success(r.message);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Holidays {year}</CardTitle>
        <CardDescription>Nobody is marked absent on a holiday, and leave doesn&apos;t count it.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form method="post" onSubmit={add} className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-start" noValidate>
          <FormField label="Date" error={errors.day} hideLabel>
            {(p) => <DatePickerInput {...p} aria-label="Holiday date" value={day} onChange={setDay} fromYear={year - 1} toYear={year + 1} />}
          </FormField>
          <FormField label="Holiday Name" error={errors.name} hideLabel>
            {(p) => <Input {...p} aria-label="Holiday name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ganesh Chaturthi" />}
          </FormField>
          <Button type="submit" variant="outline" disabled={pending}>
            <Plus />
            Add Holiday
          </Button>
        </form>
        {holidays.length ? (
          <ul className="flex flex-col divide-y divide-border text-sm">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="font-medium">{h.name}</span>
                  <span className={h.day < today ? "ml-2 text-muted-foreground" : "ml-2"}>{formatDate(h.day)}</span>
                </span>
                <Button size="icon-sm" variant="ghost" aria-label={`Remove ${h.name}`} disabled={pending} onClick={() => remove(h)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No holidays added for {year}.</p>
        )}
      </CardContent>
    </Card>
  );
}
