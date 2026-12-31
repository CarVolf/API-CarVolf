import { z } from "zod";
import { formatRegistration, indianMobile, isValidRegistration } from "../../lib/validation";
import type { ServiceOffered } from "../garage-profile/schemas";
import { istInstant, istParts } from "../appointments/schemas";

/*
 * What the customer website and app send, and the words they use (CustomerApi in BMS-CarVolf's
 * apps/customer/src/data/types.ts). Messages are shown to customers as they are.
 */

// ---------- Words shared with the apps ----------

/** Fuel names in the apps → fuel_master codes. */
const FUEL_CODES = { Petrol: "petrol", Diesel: "diesel", CNG: "cng", Electric: "electric" } as const;
export const FUELS = Object.keys(FUEL_CODES) as [Fuel, ...Fuel[]];
export type Fuel = keyof typeof FUEL_CODES;
export const fuelCode = (fuel: Fuel): string => FUEL_CODES[fuel];
export const fuelName = (code: string | null): Fuel | null => FUELS.find((f) => FUEL_CODES[f] === code) ?? null;

/** Types of work a customer searches by → the Services Offered a garage ticks in its profile. */
export const CATEGORY_SERVICES = {
  Periodic: ["General Service"],
  AC: ["AC Service"],
  Brakes: ["Mechanical Repair"],
  "Body work": ["Body Shop & Paint", "Denting"],
  Tyres: ["Tyres & Batteries", "Wheel Alignment"],
  Engine: ["Mechanical Repair", "Scanning & Diagnostics"],
} as const satisfies Record<string, readonly ServiceOffered[]>;
export type Category = keyof typeof CATEGORY_SERVICES;
export const CATEGORIES = Object.keys(CATEGORY_SERVICES) as [Category, ...Category[]];
export const categoriesOf = (offered: readonly ServiceOffered[]): Category[] =>
  CATEGORIES.filter((c) => (CATEGORY_SERVICES[c] as readonly ServiceOffered[]).some((s) => offered.includes(s)));

export const CANCEL_REASONS = ["Change of plans", "The time does not suit me", "Going to another garage", "The car is already fixed", "Booked by mistake", "Other"] as const;
/** Kept on appointments closed because their customer deleted the account. */
export const ACCOUNT_DELETED = "Customer deleted their CarVolf account";

// ---------- Limits ----------

export const MAX_VEHICLES = 20;
/** Requests waiting for an answer, across garages. */
export const MAX_OPEN_REQUESTS = 5;
export const MAX_GARAGES = 50;
export const MAX_APPOINTMENTS = 200;

// ---------- Times ----------

/** A moment as the apps write it: India time, "2027-01-02T10:00". */
export function indiaTime(at: Date): string {
  const { date, time } = istParts(at);
  return `${date}T${time}`;
}

// ---------- Bodies ----------

/** An address as accounts and codes keep it: trimmed and in small letters. Checked first, so only plain letters are changed. */
export const customerEmail = z
  .string({ error: "Enter your email." })
  .trim()
  .min(1, "Enter your email.")
  .max(254, "Enter a full email, such as name@example.com.")
  .pipe(z.email("Enter a full email, such as name@example.com."))
  .transform((v) => v.toLowerCase());

export const customerName = z
  .string({ error: "Enter your name." })
  .trim()
  .min(1, "Enter your name.")
  .max(60, "Use 60 characters or fewer.")
  .refine((v) => !/\p{Nd}/u.test(v), "A name cannot have numbers in it.")
  .refine((v) => v.length >= 2 && /\p{L}/u.test(v), "Enter your full name.")
  .refine((v) => !/\p{Cc}/u.test(v), "Enter your name on one line.");

export const emailSchema = z.object({ email: customerEmail });
export const codeSchema = emailSchema.extend({ code: z.string({ error: "Enter the 6-digit code." }).trim().regex(/^[0-9]{6}$/, "Enter the 6-digit code.") });
/** Google's ID tokens are about 1,200 characters. */
export const googleSchema = z.object({ idToken: z.string({ error: "Sign in with Google again." }).min(1, "Sign in with Google again.").max(8192, "Sign in with Google again.") });

export const detailsSchema = z.object({
  name: customerName,
  mobile: z.string({ error: "Enter your mobile number." }).max(30, "Enter a 10-digit mobile number.").pipe(indianMobile),
  /** Which wording of the terms they agreed to, such as "draft-2026-12-31-2". The app and website keep the wording. */
  consentVersion: z.string().trim().regex(/^[\w.-]{1,40}$/, "Send a consent version of 40 letters, digits, dots or hyphens at most.").nullish(),
});
export type DetailsValues = z.output<typeof detailsSchema>;

const carText = z.string({ error: "Choose the make and model." }).trim().min(1, "Choose the make and model.").max(60, "Choose the make and model.");
export const vehicleSchema = z.object({
  registration: z
    .string({ error: "Enter the registration number." })
    .trim()
    .min(1, "Enter the registration number.")
    .refine((v) => !v || isValidRegistration(v), "Enter it as on the number plate, such as RJ 14 CB 7781.")
    .transform(formatRegistration),
  make: carText,
  model: carText,
  fuel: z.enum(FUELS, "Choose the fuel."),
});
export type VehicleValues = z.output<typeof vehicleSchema>;

export const searchSchema = z.object({
  query: z.string().trim().max(80, "Use 80 characters or fewer.").default(""),
  category: z.enum(CATEGORIES, "Choose a type of work from the list.").nullish(),
});
export type SearchValues = z.output<typeof searchSchema>;

const idOf = (message: string) => z.uuid(message);
export const registerSchema = z.object({ vehicleId: idOf("Choose a vehicle.").nullish() });

export const bookingSchema = z.object({
  garageId: idOf("Choose a garage."),
  /** Left out: the garage's main branch, the one its details show. */
  branchId: idOf("Choose a branch.").nullish(),
  vehicleId: idOf("Choose a vehicle."),
  serviceIds: z.array(idOf("Choose a service from the list.")).max(20, "Choose 20 services or fewer.").default([]).transform((ids) => [...new Set(ids)]),
  problem: z.string().trim().max(500, "Use 500 characters or fewer.").nullish().transform((v) => v || null),
  preferredTime: z
    .string({ error: "Choose a time." })
    .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.")
    .refine((v) => !Number.isNaN(istInstant(v.slice(0, 10), v.slice(11)).getTime()), "Choose a time."),
});
export type BookingValues = z.output<typeof bookingSchema>;

export const cancelSchema = z.object({ reason: z.enum(CANCEL_REASONS, "Choose a reason.") });
