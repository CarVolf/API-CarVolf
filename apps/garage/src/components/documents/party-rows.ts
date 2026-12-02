import { FUEL_LABELS } from "@/features/vehicles/schemas";
import { GENDER_LABELS } from "@/features/customers/schemas";
import { formatKm } from "@bms-carvolf/utils/format";
import { formatMobile } from "@/lib/validation";

/* Label/value rows for the Customer Details and Vehicle Details cards on printed documents. */

type Row = { label: string; value: string };
const or = (v: string | null | undefined) => (v && v.trim() ? v : "—");

/** Name, Mobile, Gender (individual) or GSTIN (business), Address. */
export function customerRows(c: {
  name: string;
  phone?: string | null;
  type?: string | null;
  gender?: string | null;
  address?: string | null;
  gstin?: string | null;
}): Row[] {
  const business = c.type === "business";
  return [
    { label: "Name", value: c.name },
    { label: "Mobile", value: c.phone ? formatMobile(c.phone) : "—" },
    business
      ? { label: "GSTIN", value: or(c.gstin) }
      : { label: "Gender", value: c.gender ? (GENDER_LABELS[c.gender as keyof typeof GENDER_LABELS] ?? c.gender) : "—" },
    { label: "Address", value: or(c.address) },
  ];
}

/** Reg. No., Mfg. & Model with fuel ("Honda Civic - Diesel"), Colour & Year, Odometer. */
export function vehicleRows(v: {
  registrationNo: string;
  title: string;
  fuel?: string | null;
  colour?: string | null;
  year?: number | null;
  odometerKm?: number | null;
}): Row[] {
  const fuel = v.fuel ? (FUEL_LABELS[v.fuel as keyof typeof FUEL_LABELS] ?? v.fuel) : null;
  return [
    { label: "Reg. No.", value: v.registrationNo },
    { label: "Mfg. & Model", value: [v.title, fuel].filter(Boolean).join(" - ") || "—" },
    { label: "Colour & Year", value: [v.colour, v.year ? String(v.year) : null].filter(Boolean).join(" - ") || "—" },
    { label: "Odometer", value: v.odometerKm != null ? formatKm(v.odometerKm) : "—" },
  ];
}
