"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ComboboxInput, DatePickerInput, SelectInput } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";

const TYPES = [
  { value: "individual", label: "Individual" },
  { value: "business", label: "Business" },
  { value: "fleet", label: "Fleet" },
];
const CITIES = ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Bikaner", "Ajmer", "Alwar", "Bhilwara", "Sikar"].map((c) => ({ value: c, label: c }));

export function FieldsDemo() {
  const [type, setType] = useState("individual");
  const [city, setCity] = useState("");
  const [date, setDate] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <FormField label="Customer Type">{(p) => <SelectInput {...p} value={type} onChange={setType} options={TYPES} />}</FormField>
      <FormField label="City">{(p) => <ComboboxInput {...p} value={city} onChange={setCity} options={CITIES} placeholder="Search city" />}</FormField>
      <FormField label="Insurance Expiry">{(p) => <DatePickerInput {...p} value={date} onChange={setDate} />}</FormField>
      <div className="flex gap-2 md:col-span-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline">Row Actions</Button></DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>View</DropdownMenuItem>
            <DropdownMenuItem>Edit</DropdownMenuItem>
            <DropdownMenuItem>Archive</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="outline" onClick={() => setOpen(true)}>Open Drawer</Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent className="[--sheet-width:720px]">
            <SheetHeader>
              <SheetTitle>Drawer</SheetTitle>
              <SheetDescription>720px wide on desktop, full width on phones.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
