import { z } from "zod";
import { optionalEmail, optionalIndianPhone, optionalText, requiredText } from "@/lib/validation";
import { GARAGE_TYPES } from "@/features/platform/garages/schemas";
import { DEFAULT_HOURS, hoursSchema, optionalWebsite, parseHours, type BusinessHours } from "@/features/settings/settings-schemas";

export const SERVICES_OFFERED = [
  "General Service",
  "Mechanical Repair",
  "Body Shop & Paint",
  "Car Detailing",
  "Electrical Work",
  "AC Service",
  "Scanning & Diagnostics",
  "Wheel Alignment",
  "Tyres & Batteries",
  "Insurance Claims",
  "Pick & Drop",
  "Denting",
] as const;
export type ServiceOffered = (typeof SERVICES_OFFERED)[number];

export const SOCIAL_LINKS = [
  { key: "facebook", label: "Facebook", placeholder: "facebook.com/yourgarage" },
  { key: "instagram", label: "Instagram", placeholder: "instagram.com/yourgarage" },
  { key: "youtube", label: "YouTube", placeholder: "youtube.com/@yourgarage" },
  { key: "googleMaps", label: "Google Maps", placeholder: "maps.app.goo.gl/…" },
  { key: "x", label: "X (Twitter)", placeholder: "x.com/yourgarage" },
  { key: "linkedin", label: "LinkedIn", placeholder: "linkedin.com/company/yourgarage" },
] as const;
export type SocialKey = (typeof SOCIAL_LINKS)[number]["key"];

export const PREFERENCES = [
  { key: "publicListing", label: "Public Listing", help: "Show this garage in the CarVolf directory." },
  { key: "onlineBookings", label: "Online Bookings", help: "Let customers request appointments online." },
  { key: "whatsapp", label: "WhatsApp Updates", help: "Send job and invoice updates on WhatsApp." },
  { key: "pickDrop", label: "Pick & Drop", help: "Offer vehicle pickup and drop to customers." },
] as const;
export type PreferenceKey = (typeof PREFERENCES)[number]["key"];

export type OwnerDetails = { name?: string; phone?: string; email?: string; designation?: string };

export type GarageProfileJson = {
  owner: OwnerDetails;
  services: ServiceOffered[];
  hours: BusinessHours;
  social: Record<SocialKey, string | undefined>;
  preferences: Record<PreferenceKey, boolean>;
};

export const DEFAULT_PREFERENCES: Record<PreferenceKey, boolean> = { publicListing: true, onlineBookings: false, whatsapp: true, pickDrop: false };

/** Read garage.profile tolerantly: unknown or malformed values fall back to defaults. */
export function parseGarageProfile(value: unknown): GarageProfileJson {
  const src = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const services = Array.isArray(src.services)
    ? src.services.filter((s): s is ServiceOffered => (SERVICES_OFFERED as readonly string[]).includes(s as string))
    : [];
  const socialSrc = (src.social && typeof src.social === "object" ? src.social : {}) as Record<string, unknown>;
  const ownerSrc = (src.owner && typeof src.owner === "object" ? src.owner : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const prefSrc = (src.preferences && typeof src.preferences === "object" ? src.preferences : {}) as Record<string, unknown>;
  return {
    owner: { name: str(ownerSrc.name), phone: str(ownerSrc.phone), email: str(ownerSrc.email), designation: str(ownerSrc.designation) },
    services,
    hours: src.hours ? parseHours(src.hours) : DEFAULT_HOURS,
    social: Object.fromEntries(SOCIAL_LINKS.map(({ key }) => [key, typeof socialSrc[key] === "string" && socialSrc[key] ? socialSrc[key] : undefined])) as GarageProfileJson["social"],
    preferences: Object.fromEntries(
      PREFERENCES.map(({ key }) => [key, typeof prefSrc[key] === "boolean" ? prefSrc[key] : DEFAULT_PREFERENCES[key]]),
    ) as GarageProfileJson["preferences"],
  };
}

const optionalYear = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? Number(v) : undefined))
  .pipe(
    z
      .number({ error: "Enter a year, e.g. 2012." })
      .int("Enter a year, e.g. 2012.")
      .min(1900, "Enter a year after 1900.")
      .refine((y) => y <= new Date().getFullYear(), "The year can't be in the future.")
      .optional(),
  );

export const garageProfileSchema = z.object({
  /** Changes go to CarVolf approval. */
  name: requiredText("the garage name", 120),
  tagline: optionalText(120),
  description: optionalText(500),
  phone: optionalIndianPhone,
  email: optionalEmail,
  website: optionalWebsite,
  establishedYear: optionalYear,
  businessType: z.enum(GARAGE_TYPES, "Choose the business type."),
  owner: z.object({ name: optionalText(120), phone: optionalIndianPhone, email: optionalEmail, designation: optionalText(80) }),
  services: z.array(z.enum(SERVICES_OFFERED)),
  hours: hoursSchema,
  social: z.object({ facebook: optionalWebsite, instagram: optionalWebsite, youtube: optionalWebsite, googleMaps: optionalWebsite, x: optionalWebsite, linkedin: optionalWebsite }),
  preferences: z.object({ publicListing: z.boolean(), onlineBookings: z.boolean(), whatsapp: z.boolean(), pickDrop: z.boolean() }),
});
export type GarageProfileInput = z.input<typeof garageProfileSchema>;
export type GarageProfileValues = z.output<typeof garageProfileSchema>;

/** Days left until a date, never negative. */
export function daysLeft(until: Date | string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(until).getTime() - now.getTime()) / 864e5));
}
