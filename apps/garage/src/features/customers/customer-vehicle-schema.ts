import { z } from "zod";
import {
  indianMobile,
  optionalDate,
  optionalEmail,
  optionalGstin,
  optionalIndianMobile,
  optionalPincode,
  optionalText,
  registrationNumber,
  requiredText,
} from "@/lib/validation";
import { optionCode } from "@/features/vehicles/options";
import { CHANNELS, GENDERS } from "./schemas";

/*
 * Add Customer & Vehicle: one form, one save. The customer is either new (all the customer
 * fields below) or an existing one picked by name (`existingCustomerId`), in which case only the
 * vehicle is added. Used as a full page and as a side sheet inside Check-In, Job Card and
 * Invoice.
 */

const optionalUuid = z.uuid().optional().or(z.literal("").transform(() => undefined));
const thisYear = new Date().getFullYear();

const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .pipe(z.string().regex(/^\d+$/, message).transform(Number).pipe(z.number().int().min(min, message).max(max, message)));

/** A new customer: name, contacts, and where they live (state, city and PIN are required). */
export const newCustomerSchema = z
  .object({
    type: z.enum(["individual", "business"]),
    name: requiredText("the customer's name", 120),
    companyName: optionalText(160),
    gstin: optionalGstin,
    phone: indianMobile,
    /** WhatsApp is the phone number unless unticked. */
    whatsappSame: z.boolean(),
    whatsapp: optionalIndianMobile,
    email: optionalEmail,
    dateOfBirth: optionalDate,
    gender: z.enum(GENDERS).optional().or(z.literal("").transform(() => undefined)),
    preferredChannel: z.enum(CHANNELS, { error: "Choose how to reach them." }),
    addressLine1: optionalText(200),
    stateId: z.uuid("Choose a state."),
    cityId: z.uuid("Choose a city."),
    pincode: optionalPincode,
  })
  .superRefine((v, ctx) => {
    if (v.type === "business" && !v.companyName) ctx.addIssue({ code: "custom", path: ["companyName"], message: "Enter the company name." });
    if (!v.pincode) ctx.addIssue({ code: "custom", path: ["pincode"], message: "Enter the 6-digit PIN code." });
    if (!v.whatsappSame && !v.whatsapp) ctx.addIssue({ code: "custom", path: ["whatsapp"], message: "Enter the WhatsApp number, or tick Same as phone." });
    // Run even when another field is already wrong, so every problem shows at once.
  }, { when: () => true });
export type NewCustomerValues = z.output<typeof newCustomerSchema>;

/** The vehicle: registration, make, model, fuel and odometer are required. */
export const newVehicleSchema = z.object({
  vin: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, "") : undefined))
    .pipe(z.string().regex(/^[A-HJ-NPR-Z0-9]{11,17}$/, "Enter the 17-character VIN (chassis number).").optional()),
  registrationNo: registrationNumber,
  make: requiredText("the brand", 60),
  model: requiredText("the model", 80),
  variant: optionalText(120),
  /** Set only when the variant was picked from the Vehicle Master. */
  variantId: optionalUuid,
  fuel: optionCode("Choose the fuel type."),
  engineNo: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  transmission: optionCode("Choose a transmission from the list.").optional().or(z.literal("").transform(() => undefined)),
  colour: optionalText(40),
  year: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(wholeNumber(1950, thisYear + 1, `Enter a year between 1950 and ${thisYear + 1}.`).optional()),
  odometerKm: wholeNumber(0, 2_000_000, "Enter the odometer reading in km."),
});
export type NewVehicleValues = z.output<typeof newVehicleSchema>;

export const customerVehicleSchema = z
  .object({
    /** Set when the name search picked an existing customer: only the vehicle is added. */
    existingCustomerId: optionalUuid,
    customer: z.unknown(),
    vehicle: newVehicleSchema,
    /** Set after the user confirms a mobile number another customer already uses. */
    allowDuplicatePhone: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.existingCustomerId) return;
    const c = newCustomerSchema.safeParse(v.customer);
    if (!c.success) for (const issue of c.error.issues) ctx.addIssue({ ...issue, path: ["customer", ...issue.path] } as never);
  }, { when: () => true });

export type CustomerVehicleInput = {
  existingCustomerId: string;
  customer: z.input<typeof newCustomerSchema>;
  vehicle: z.input<typeof newVehicleSchema>;
  allowDuplicatePhone?: boolean;
};

/** What the form hands back to whoever opened it. */
export type CustomerVehicleResult = {
  customerId: string;
  customerName: string;
  customerCode: string;
  customerPhone: string;
  vehicleId: string;
  registrationNo: string;
  make: string;
  model: string;
  /** The master model of the picked variant; null when typed by hand. */
  modelId: string | null;
  odometerKm: number;
};
