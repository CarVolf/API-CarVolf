import { FUEL_LABELS, TRANSMISSION_LABELS } from "@/features/vehicles/schemas";
import { GENDER_LABELS } from "@/features/customers/schemas";
import { formatDate, formatKm } from "@/lib/format";
import { formatMobile } from "@/lib/validation";

/* Label/value rows for the Customer Details and Vehicle Details cards on printed documents. */

type Row = { label: string; value: string };
const or = (v: string | null | undefined) => (v && v.trim() ? v : "—");

export function customerRows(c: {
  name: string;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  gstin?: string | null;
}): Row[] {
  return [
    { label: "Name", value: c.name },
    { label: "Phone", value: c.phone ? formatMobile(c.phone) : "—" },
    { label: "Email", value: or(c.email) },
    { label: "DOB", value: c.dateOfBirth ? formatDate(c.dateOfBirth) : "—" },
    { label: "Gender", value: c.gender ? (GENDER_LABELS[c.gender as keyof typeof GENDER_LABELS] ?? c.gender) : "—" },
    { label: "Address", value: or(c.address) },
    ...(c.gstin ? [{ label: "GSTIN", value: c.gstin }] : []),
  ];
}

export function vehicleRows(v: {
  vin?: string | null;
  registrationNo: string;
  title: string;
  fuel?: string | null;
  transmission?: string | null;
  colour?: string | null;
  year?: number | null;
  odometerKm?: number | null;
}): Row[] {
  const fuel = v.fuel ? (FUEL_LABELS[v.fuel as keyof typeof FUEL_LABELS] ?? v.fuel) : null;
  const trans = v.transmission ? (TRANSMISSION_LABELS[v.transmission as keyof typeof TRANSMISSION_LABELS] ?? v.transmission) : null;
  return [
    { label: "VIN", value: or(v.vin) },
    { label: "Reg. No.", value: v.registrationNo },
    { label: "Mfg. & Model", value: or(v.title) },
    { label: "Fuel & Trans.", value: [fuel, trans].filter(Boolean).join(" - ") || "—" },
    { label: "Colour & Year", value: [v.colour, v.year ? String(v.year) : null].filter(Boolean).join(" - ") || "—" },
    { label: "Odometer", value: v.odometerKm != null ? formatKm(v.odometerKm) : "—" },
  ];
}
