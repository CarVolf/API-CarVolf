import { z } from "zod";
import { optionalDate, optionalText, registrationNumber, requiredText } from "@/lib/validation";

export const FUELS = ["petrol", "diesel", "cng", "lpg", "electric", "hybrid"] as const;
export const TRANSMISSIONS = ["manual", "automatic", "amt", "cvt", "dct", "imt"] as const;
export const VEHICLE_STATUSES = ["in_workshop", "active", "inactive"] as const;

export type Fuel = (typeof FUELS)[number];
export type Transmission = (typeof TRANSMISSIONS)[number];
export type VehicleDisplayStatus = (typeof VEHICLE_STATUSES)[number];

export const FUEL_LABELS: Record<Fuel, string> = {
  petrol: "Petrol",
  diesel: "Diesel",
  cng: "CNG",
  lpg: "LPG",
  electric: "Electric",
  hybrid: "Hybrid",
};
export const TRANSMISSION_LABELS: Record<Transmission, string> = {
  manual: "Manual",
  automatic: "Automatic",
  amt: "AMT",
  cvt: "CVT",
  dct: "DCT",
  imt: "iMT",
};

/** Optional whole number from a text/number input; "" → undefined. */
const optionalInt = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/,/g, "") : undefined))
    .pipe(
      z
        .string()
        .regex(/^\d+$/, message)
        .transform(Number)
        .pipe(z.number().int().min(min, message).max(max, message))
        .optional(),
    );

const optionalUuid = z.uuid().optional().or(z.literal("").transform(() => undefined));

const thisYear = new Date().getFullYear();

/** One schema for the vehicle form (client) and the create/update actions (server). Owner is separate. */
export const vehicleSchema = z.object({
  registrationNo: registrationNumber,
  make: requiredText("the make", 60),
  model: requiredText("the model", 80),
  variant: optionalText(120),
  /** Set only when the variant was picked from the Vehicle Master. */
  variantId: optionalUuid,
  year: optionalInt(1950, thisYear + 1, `Enter a year between 1950 and ${thisYear + 1}.`),
  fuel: z.enum(FUELS).optional(),
  transmission: z.enum(TRANSMISSIONS).optional(),
  colour: optionalText(40),
  vin: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, "") : undefined))
    .pipe(z.string().regex(/^[A-HJ-NPR-Z0-9]{11,17}$/, "Enter the 17-character VIN (chassis number).").optional()),
  engineNo: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  odometerKm: optionalInt(0, 2_000_000, "Enter the odometer reading in km."),
  insuranceProvider: optionalText(80),
  insurancePolicyNo: optionalText(60),
  insuranceExpiry: optionalDate,
  pucExpiry: optionalDate,
  rcExpiry: optionalDate,
  warrantyExpiry: optionalDate,
  nextServiceDue: optionalDate,
  nextServiceKm: optionalInt(0, 2_000_000, "Enter the next service reading in km."),
  notes: optionalText(2000),
});

export const createVehicleSchema = vehicleSchema.extend({
  customerId: z.uuid("Choose the owner, or add a new customer."),
});

export const changeOwnerSchema = z.object({
  customerId: z.uuid("Choose the new owner."),
});

export type VehicleInput = z.input<typeof vehicleSchema>;
export type VehicleValues = z.output<typeof vehicleSchema>;
export type CreateVehicleInput = z.input<typeof createVehicleSchema>;

/** Owner as shown in pickers and headers. */
export type OwnerOption = { id: string; name: string; code: string; phone: string };

export function vehicleTitle(v: { make: string; model: string; variant?: string | null }) {
  return [v.make, v.model, v.variant].filter(Boolean).join(" ");
}

export function displayStatus(status: "active" | "inactive", openJobs: number): VehicleDisplayStatus {
  if (openJobs > 0) return "in_workshop";
  return status;
}
