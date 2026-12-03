import { z } from "zod";
import { optionCode } from "@/features/vehicles/options";

/*
 * Shared master data (platform console). Schemas run in the dialog (React Hook Form) and
 * again in the server action, so client and server validate the same way.
 */

export const MASTER_STATUSES = ["active", "inactive", "upcoming"] as const;
export type MasterStatus = (typeof MASTER_STATUSES)[number];

/** Body types seen in the master (stored lower-case; the column is an open list). */
export const BODY_TYPES = ["hatchback", "sedan", "crossover", "suv", "luxury suv", "muv", "pickup", "van", "coupe", "convertible", "sports car"] as const;
export const bodyTypeLabel = (v: string | null | undefined) =>
  !v ? "—" : v === "suv" || v === "muv" ? v.toUpperCase() : v === "luxury suv" ? "Luxury SUV" : v.replace(/\b\w/g, (c) => c.toUpperCase());

/** GST slabs in basis points. */
export const GST_RATES = [0, 500, 1200, 1800, 2800, 4000] as const;
export const formatRate = (bp: number | null | undefined) => (bp == null ? "—" : `${bp / 100}%`);

const name = (what: string, max = 80) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${what}.`)
    .max(max, `Keep the ${what} under ${max} characters.`)
    .transform((s) => s.replace(/\s+/g, " "));
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((s) => (s ? s : null));
const uuid = (message: string) => z.uuid(message);
const status = z.enum(MASTER_STATUSES, { message: "Choose a status." });
const gstRate = z.coerce.number().refine((v) => (GST_RATES as readonly number[]).includes(v), "Choose a GST rate.");

// ---------- Vehicles ----------

export const makeSchema = z.object({
  name: name("manufacturer name", 60),
  segment: optionCode("Choose a segment."),
  country: optionalText(60, "Keep the country under 60 characters."),
  status,
});
export type MakeInput = z.input<typeof makeSchema>;

export const modelSchema = z.object({
  makeId: uuid("Choose the manufacturer."),
  name: name("model name", 60),
  bodyType: z
    .string()
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => s === null || (BODY_TYPES as readonly string[]).includes(s), "Choose a body type."),
  launchYear: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? Number(s) : null))
    .refine((n) => n === null || (Number.isInteger(n) && n >= 1950 && n <= 2100), "Enter a year between 1950 and 2100."),
  status,
});
export type ModelInput = z.input<typeof modelSchema>;

export const variantSchema = z.object({
  modelId: uuid("Choose the model."),
  name: name("variant name", 80),
  fuel: optionCode("Choose the fuel."),
  transmission: optionCode("Choose the transmission."),
  engineCc: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? Number(s) : null))
    .refine((n) => n === null || (Number.isInteger(n) && n > 0 && n <= 10000), "Enter the engine size in cc, e.g. 1197."),
  status,
});
export type VariantInput = z.input<typeof variantSchema>;

// ---------- Vehicle options (fuel types, transmissions, segments) ----------

export const VEHICLE_OPTION_KINDS = ["fuel", "transmission", "segment"] as const;
export type VehicleOptionKind = (typeof VEHICLE_OPTION_KINDS)[number];

export const vehicleOptionSchema = z.object({
  name: name("name", 40),
  status: z.enum(["active", "inactive"], { message: "Choose a status." }),
});
export type VehicleOptionInput = z.input<typeof vehicleOptionSchema>;

/** "Plug-in Hybrid" → "plug_in_hybrid": the code stored on records, fixed once created. */
export const optionCodeFrom = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

// ---------- Services ----------

export const categorySchema = z.object({ name: name("category name", 60) });
export type CategoryInput = z.input<typeof categorySchema>;

export const serviceSchema = z.object({
  categoryId: uuid("Choose the category."),
  name: name("service name", 100),
  description: optionalText(300, "Keep the description under 300 characters."),
  sacCode: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => s === null || /^\d{4,8}$/.test(s), "SAC is 4 to 8 digits, e.g. 9987."),
  /** Rupees as typed; stored in paise. */
  price: z
    .string()
    .trim()
    .min(1, "Enter the default price.")
    .refine((s) => /^\d{1,7}(\.\d{1,2})?$/.test(s.replace(/,/g, "")), "Enter an amount in rupees, e.g. 1499 or 1499.50."),
  minutes: z
    .string()
    .trim()
    .min(1, "Enter the time in minutes.")
    .refine((s) => /^\d+$/.test(s) && Number(s) >= 5 && Number(s) <= 14400, "Enter minutes between 5 and 14,400."),
  taxRate: gstRate,
  status,
});
export type ServiceInput = z.input<typeof serviceSchema>;

export const OVERRIDE_FIELDS = ["price", "minutes"] as const;
export const bulkResetSchema = z.object({
  serviceId: uuid("Unknown service."),
  garageIds: z.array(z.uuid()).min(1, "Select at least one garage.").max(500, "Reset at most 500 garages at a time."),
  fields: z.array(z.enum(OVERRIDE_FIELDS)).min(1, "Choose price, time or both."),
});
export type BulkResetInput = z.input<typeof bulkResetSchema>;

// ---------- Locations ----------

export const stateSchema = z.object({
  name: name("state name", 60),
  code: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .refine((s) => /^[A-Z]{2}$/.test(s), "The RTO code is two letters, e.g. RJ."),
  gstCode: z
    .string()
    .trim()
    .refine((s) => /^\d{2}$/.test(s) && Number(s) >= 1 && Number(s) <= 99, "The GST state code is two digits, e.g. 08."),
  isUnionTerritory: z.boolean(),
});
export type StateInput = z.input<typeof stateSchema>;

export const citySchema = z.object({ stateId: uuid("Choose the state."), name: name("city name", 60) });
export type CityInput = z.input<typeof citySchema>;

// ---------- Parts ----------

export const partCategorySchema = z.object({
  name: name("category name", 60),
  hsnCode: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => s === null || /^\d{4,8}$/.test(s), "HSN is 4 to 8 digits, e.g. 8708."),
  defaultTaxRate: z
    .string()
    .optional()
    .transform((s) => (s ? Number(s) : null))
    .refine((n) => n === null || (GST_RATES as readonly number[]).includes(n), "Choose a GST rate."),
});
export type PartCategoryInput = z.input<typeof partCategorySchema>;

export const partBrandSchema = z.object({ name: name("brand name", 60), isOem: z.boolean() });
export type PartBrandInput = z.input<typeof partBrandSchema>;

/** "1,499.50" → 149950 paise, integer maths only. */
export function rupeesInputToPaise(input: string): number {
  const [whole = "0", frac = ""] = input.replace(/,/g, "").trim().split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

export const paiseToRupeesInput = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));
