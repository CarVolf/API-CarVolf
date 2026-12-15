import { z } from "zod";
import {
  indianMobile,
  optionalDate,
  optionalEmail,
  optionalGstin,
  optionalIndianMobile,
  optionalPincode,
  optionalText,
  requiredText,
} from "../../lib/validation";

export const CUSTOMER_TYPES = ["individual", "business", "fleet"] as const;
export const CHANNELS = ["whatsapp", "phone", "email", "sms"] as const;
export const GENDERS = ["male", "female", "other", "prefer_not_to_say"] as const;

export const CUSTOMER_TYPE_LABELS: Record<(typeof CUSTOMER_TYPES)[number], string> = {
  individual: "Individual",
  business: "Business",
  fleet: "Fleet",
};
export const CHANNEL_LABELS: Record<(typeof CHANNELS)[number], string> = {
  whatsapp: "WhatsApp",
  phone: "Phone",
  email: "Email",
  sms: "SMS",
};
export const GENDER_LABELS: Record<(typeof GENDERS)[number], string> = {
  male: "Male",
  female: "Female",
  other: "Other",
  prefer_not_to_say: "Prefer not to say",
};

/** One schema for the form (client) and the action (server). */
export const customerSchema = z
  .object({
    name: requiredText("the customer's name", 120),
    phone: indianMobile,
    whatsapp: optionalIndianMobile,
    email: optionalEmail,
    type: z.enum(CUSTOMER_TYPES),
    companyName: optionalText(160),
    gstin: optionalGstin,
    dateOfBirth: optionalDate,
    gender: z.enum(GENDERS).optional(),
    addressLine1: optionalText(200),
    addressLine2: optionalText(200),
    stateId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    cityId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    pincode: optionalPincode,
    preferredChannel: z.enum(CHANNELS),
    tags: z
      .string()
      .optional()
      .transform((v) =>
        (v ?? "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 10),
      ),
    notes: optionalText(1000),
    /** Set after the user confirms a duplicate phone is intended (shared family numbers). */
    allowDuplicatePhone: z.boolean().optional(),
  })
  .refine((v) => v.type === "individual" || !!v.companyName, {
    path: ["companyName"],
    message: "Enter the company name for business and fleet customers.",
  });

export type CustomerInput = z.input<typeof customerSchema>;
export type CustomerValues = z.output<typeof customerSchema>;
