"use client";

import { useMemo, useState } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { format, isValid, parseISO } from "date-fns";
import { CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Themed form controls (replace native <select> and <input type="date">).
 * Values are plain strings ("" = empty), so they drop into Zod schemas unchanged.
 * Pass the FormField render props ({ id, aria-* }) straight through for labels and errors.
 */

export type Option = { value: string; label: string; disabled?: boolean };

const EMPTY_OPTION = "__empty__";

type A11y = { id?: string; "aria-label"?: string; "aria-invalid"?: true; "aria-describedby"?: string; required?: boolean };

// ---------- Select: short static lists (type, status, gender, rate…) ----------

export function SelectInput({
  value,
  onChange,
  options,
  placeholder = "Select…",
  disabled,
  className,
  onBlur,
  ...a11y
}: A11y & {
  value: string | undefined | null;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
}) {
  // An explicit "" option ("Not specified", "No permissions") must show as selected, so it
  // travels under a sentinel inside the select and maps back to "" for the form.
  const hasEmpty = options.some((o) => o.value === "");
  const toInner = (v: string) => (v === "" ? EMPTY_OPTION : v);
  const items = useMemo(() => options.map((o) => ({ value: toInner(o.value), label: o.label })), [options]);
  return (
    <Select
      items={items}
      value={value ? value : hasEmpty ? EMPTY_OPTION : null}
      onValueChange={(v) => onChange(v == null || v === EMPTY_OPTION ? "" : String(v))}
      disabled={disabled}
    >
      <SelectTrigger
        id={a11y.id}
        aria-label={a11y["aria-label"]}
        aria-invalid={a11y["aria-invalid"]}
        aria-describedby={a11y["aria-describedby"]}
        onBlur={onBlur}
        className={cn(
          "w-full justify-between rounded-control hairline border-ui-border-field bg-ui-bg-field px-3.5 txt-compact-medium text-ui-fg-base hover:bg-ui-bg-field-hover data-[popup-open]:border-ui-border-interactive data-[popup-open]:bg-ui-bg-base aria-invalid:border-ui-border-error [&_svg]:text-ui-fg-icon",
          className,
        )}
      >
        <SelectValue placeholder={<span className="text-ui-fg-muted">{placeholder}</span>} />
      </SelectTrigger>
      <SelectContent className="max-h-80 min-w-(--anchor-width) rounded-menu p-1 shadow-elevation-flyout">
        {options.map((o) => (
          <SelectItem key={o.value || EMPTY_OPTION} value={toInner(o.value)} disabled={o.disabled} className="txt-compact-medium">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---------- Combobox: long or searchable lists (states, cities, makes, customers…) ----------

export function ComboboxInput({
  value,
  onChange,
  options,
  placeholder = "Search…",
  emptyText = "No matches.",
  disabled,
  className,
  onBlur,
  ...a11y
}: A11y & {
  value: string | undefined | null;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
}) {
  const items = useMemo(
    () => ComboboxPrimitive.createItems(options, { getValue: (o) => o.value, getLabel: (o) => o.label }),
    [options],
  );
  return (
    <Combobox
      items={items}
      value={value ? value : null}
      onValueChange={(v) => onChange(v == null ? "" : String(v))}
      disabled={disabled}
    >
      <ComboboxInputPrimitive
        id={a11y.id}
        aria-label={a11y["aria-label"]}
        aria-invalid={a11y["aria-invalid"]}
        aria-describedby={a11y["aria-describedby"]}
        onBlur={onBlur}
        placeholder={placeholder}
        showClear={Boolean(value)}
        className={cn("w-full", className)}
      />
      <ComboboxContent className="rounded-menu p-1 shadow-elevation-flyout">
        <ComboboxEmpty className="px-3 py-2 txt-compact-small text-ui-fg-muted">{emptyText}</ComboboxEmpty>
        <ComboboxList className="max-h-72">
          {(o: Option) => (
            <ComboboxItem key={o.value} value={o.value} disabled={o.disabled} className="txt-compact-medium">
              {o.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

// ---------- Date picker: stores "YYYY-MM-DD" ----------

const toDate = (v: string | undefined | null) => {
  if (!v) return undefined;
  const d = parseISO(v);
  return isValid(d) ? d : undefined;
};

export function DatePickerInput({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled,
  fromYear = 1950,
  toYear,
  className,
  onBlur,
  ...a11y
}: A11y & {
  value: string | undefined | null;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  fromYear?: number;
  toYear?: number;
  className?: string;
  onBlur?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative">
        <PopoverTrigger
          id={a11y.id}
          aria-label={a11y["aria-label"]}
          aria-invalid={a11y["aria-invalid"]}
          aria-describedby={a11y["aria-describedby"]}
          disabled={disabled}
          onBlur={onBlur}
          className={cn(
            "flex h-10 w-full items-center gap-2 rounded-control hairline border-ui-border-field bg-ui-bg-field px-3.5 text-left txt-compact-medium text-ui-fg-base outline-none hover:bg-ui-bg-field-hover focus-visible:border-ui-border-interactive disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-ui-border-error data-[popup-open]:border-ui-border-interactive data-[popup-open]:bg-ui-bg-base",
            className,
          )}
        >
          <CalendarDays className="size-4 shrink-0 text-ui-fg-icon" aria-hidden />
          <span className={cn("flex-1 truncate", !selected && "text-ui-fg-muted")}>
            {selected ? format(selected, "d MMM yyyy") : placeholder}
          </span>
        </PopoverTrigger>
        {selected && !disabled && (
          <Button
            type="button"
            variant="transparent"
            size="icon-small"
            aria-label="Clear date"
            className="absolute top-1/2 right-1 -translate-y-1/2"
            onClick={() => onChange("")}
          >
            <X />
          </Button>
        )}
      </div>
      <PopoverContent align="start" className="w-auto rounded-menu p-2 shadow-elevation-flyout">
        <CalendarPanel
          selected={selected}
          fromYear={fromYear}
          toYear={toYear}
          onSelect={(d) => {
            onChange(d ? format(d, "yyyy-MM-dd") : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Mounted only while the popup is open, so "today" is read in the browser, never during prerender. */
function CalendarPanel({
  selected,
  fromYear,
  toYear,
  onSelect,
}: {
  selected: Date | undefined;
  fromYear: number;
  toYear?: number;
  onSelect: (d: Date | undefined) => void;
}) {
  const end = toYear ?? new Date().getFullYear() + 10;
  return (
    <Calendar
      className="[--cell-size:2.25rem]"
      mode="single"
      selected={selected}
      defaultMonth={selected}
      captionLayout="dropdown"
      startMonth={new Date(fromYear, 0)}
      endMonth={new Date(end, 11)}
      onSelect={onSelect}
    />
  );
}

// ---------- React Hook Form bindings ----------

type Bound<T extends FieldValues> = { control: Control<T>; name: FieldPath<T> };

export function FormSelect<T extends FieldValues>({ control, name, ...props }: Bound<T> & Omit<React.ComponentProps<typeof SelectInput>, "value" | "onChange">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <SelectInput {...props} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} />}
    />
  );
}

export function FormCombobox<T extends FieldValues>({ control, name, ...props }: Bound<T> & Omit<React.ComponentProps<typeof ComboboxInput>, "value" | "onChange">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <ComboboxInput {...props} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} />}
    />
  );
}

export function FormDatePicker<T extends FieldValues>({ control, name, ...props }: Bound<T> & Omit<React.ComponentProps<typeof DatePickerInput>, "value" | "onChange">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <DatePickerInput {...props} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} />}
    />
  );
}
