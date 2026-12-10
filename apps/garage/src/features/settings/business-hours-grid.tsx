"use client";

import { SelectInput } from "@/components/forms/fields";
import { Switch } from "@bms-carvolf/ui/switch";
import { DAY_LABELS, DAYS, type BusinessHours, type Day } from "@bms-carvolf/core/features/settings/settings-schemas";
import { timeSlotOptions } from "./time-slots";

type DayErrors = Partial<Record<Day, { from?: { message?: string }; to?: { message?: string } }>>;

/**
 * Seven-day opening hours: open switch plus from/to times. Controlled; used by the branch
 * Hours tab and the Garage Profile through a React Hook Form Controller.
 */
export function BusinessHoursGrid({
  value,
  onChange,
  errors,
  disabled,
}: {
  value: BusinessHours;
  onChange: (next: BusinessHours) => void;
  errors?: DayErrors;
  disabled?: boolean;
}) {
  function set(day: Day, patch: Partial<BusinessHours[Day]>) {
    onChange({ ...value, [day]: { ...value[day], ...patch } });
  }

  return (
    <div className="flex flex-col">
      {DAYS.map((day) => {
        const d = value[day];
        const err = errors?.[day]?.to?.message ?? errors?.[day]?.from?.message;
        return (
          <div key={day} className="grid grid-cols-[110px_auto_1fr] items-center gap-x-4 gap-y-1 py-2 border-b border-border last:border-0">
            <span className="text-sm font-medium text-foreground">{DAY_LABELS[day]}</span>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Switch checked={d.open} onCheckedChange={(open) => set(day, { open })} disabled={disabled} aria-label={`Open on ${DAY_LABELS[day]}`} />
              <span className="w-12">{d.open ? "Open" : "Closed"}</span>
            </label>
            {d.open ? (
              <div className="flex items-center gap-2">
                <SelectInput
                  value={d.from}
                  onChange={(from) => set(day, { from })}
                  options={timeSlotOptions(d.from)}
                  placeholder="Opens"
                  disabled={disabled}
                  aria-label={`${DAY_LABELS[day]} opens at`}
                  aria-invalid={err ? true : undefined}
                  className="w-32 tabular-nums"
                />
                <span className="text-sm text-muted-foreground">to</span>
                <SelectInput
                  value={d.to}
                  onChange={(to) => set(day, { to })}
                  options={timeSlotOptions(d.to)}
                  placeholder="Closes"
                  disabled={disabled}
                  aria-label={`${DAY_LABELS[day]} closes at`}
                  aria-invalid={err ? true : undefined}
                  className="w-32 tabular-nums"
                />
              </div>
            ) : (
              <span />
            )}
            {err && <p className="col-start-3 text-xs text-destructive">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}
