import { z } from "zod";

/*
 * Fuel types, transmissions and vehicle segments come from the Vehicle Master option lists
 * (fuel_master, transmission_master, vehicle_segment_master). Records store the code; screens
 * show the name. Client-safe: no database access here.
 */

export type VehicleOption = { code: string; name: string; active: boolean };

/** The name for a stored code; falls back to the code if the option was renamed away or is unknown. */
export function optionLabel(options: readonly VehicleOption[], code: string | null | undefined): string | null {
  if (!code) return null;
  return options.find((o) => o.code === code)?.name ?? code;
}

/** Code → name, for tables and exports that label many rows. */
export function optionLabels(options: readonly VehicleOption[]): Record<string, string> {
  return Object.fromEntries(options.map((o) => [o.code, o.name]));
}

/** Select options: active entries, plus the record's current one even if it has been set Inactive. */
export function optionChoices(options: readonly VehicleOption[], current?: string | null): { value: string; label: string }[] {
  return options.filter((o) => o.active || o.code === current).map((o) => ({ value: o.code, label: o.name }));
}

/** Shape check only; the server checks the code exists in its list (vehicle-option-check.ts). */
export const optionCode = (message: string) => z.string({ error: message }).trim().regex(/^[a-z0-9_]{1,40}$/, message);

/** "Petrol, Manual" for a master variant. */
export function fuelAndTransmission(
  lists: { fuels: readonly VehicleOption[]; transmissions: readonly VehicleOption[] },
  v: { fuel: string; transmission: string },
): string {
  return `${optionLabel(lists.fuels, v.fuel)}, ${optionLabel(lists.transmissions, v.transmission)}`;
}
