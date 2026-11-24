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

/**
 * Social links. Where the site has usernames (`base`), the garage types only the username and
 * the full link is built from it; Google Maps has no username, so it takes the full link.
 */
export const SOCIAL_LINKS = [
  { key: "facebook", label: "Facebook", base: "https://www.facebook.com/", placeholder: "yourgarage" },
  { key: "instagram", label: "Instagram", base: "https://www.instagram.com/", placeholder: "yourgarage" },
  { key: "youtube", label: "YouTube", base: "https://www.youtube.com/@", placeholder: "yourgarage" },
  { key: "x", label: "X (Twitter)", base: "https://x.com/", placeholder: "yourgarage" },
  { key: "linkedin", label: "LinkedIn", base: "https://www.linkedin.com/company/", placeholder: "yourgarage" },
  { key: "googleMaps", label: "Google Maps", base: null, placeholder: "maps.app.goo.gl/…" },
] as const;
export type SocialKey = (typeof SOCIAL_LINKS)[number]["key"];

/** The address shown in front of the username box: "facebook.com/". */
export const socialPrefix = (base: string) => base.replace(/^https:\/\/(www\.)?/, "");

/** A saved link → the username the form shows ("https://www.facebook.com/shree" → "shree"). Unknown shapes come back whole. */
export function socialHandle(base: string | null, url: string | undefined | null): string {
  if (!url) return "";
  if (!base) return url;
  const bare = url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/+$/, "");
  const prefix = socialPrefix(base);
  return bare.toLowerCase().startsWith(prefix.toLowerCase()) ? bare.slice(prefix.length) : url;
}

const HANDLE = /^[A-Za-z0-9._-]{1,100}$/;

/** Username (or a pasted link to the profile) → the full link; "" → undefined. */
const socialUsername = (base: string, label: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => {
      if (!v) return undefined;
      // A pasted profile link: keep its last path part. A leading @ is dropped.
      const last = v.includes("/") ? v.replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop()! : v;
      return last.replace(/^@/, "");
    })
    .refine((v) => v === undefined || HANDLE.test(v), `Enter the ${label} username only: letters, numbers, dots, dashes or underscores.`)
    .transform((v) => (v ? `${base}${v}` : undefined));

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
  hours: hoursSchema,
  social: z.object({
    facebook: socialUsername("https://www.facebook.com/", "Facebook"),
    instagram: socialUsername("https://www.instagram.com/", "Instagram"),
    youtube: socialUsername("https://www.youtube.com/@", "YouTube"),
    x: socialUsername("https://x.com/", "X"),
    linkedin: socialUsername("https://www.linkedin.com/company/", "LinkedIn"),
    googleMaps: optionalWebsite,
  }),
  preferences: z.object({ publicListing: z.boolean(), onlineBookings: z.boolean(), whatsapp: z.boolean(), pickDrop: z.boolean() }),
});
export type GarageProfileInput = z.input<typeof garageProfileSchema>;
export type GarageProfileValues = z.output<typeof garageProfileSchema>;

/** Days left until a date, never negative. */
export function daysLeft(until: Date | string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(until).getTime() - now.getTime()) / 864e5));
}
