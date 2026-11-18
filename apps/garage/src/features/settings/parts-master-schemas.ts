import type { z } from "zod";
import { partBrandSchema, partCategorySchema } from "@/features/platform/masters/schemas";

/*
 * Settings → Parts Master: the garage's own part categories and brands. Same rules as the
 * shared CarVolf lists (name, 4–8 digit HSN, a GST slab), so a garage entry behaves exactly
 * like a shared one in the part drawer. Brands carry no OEM flag here.
 */
export const garagePartCategorySchema = partCategorySchema;
export type GaragePartCategoryInput = z.input<typeof garagePartCategorySchema>;

export const garagePartBrandSchema = partBrandSchema.pick({ name: true });
export type GaragePartBrandInput = z.input<typeof garagePartBrandSchema>;

export type GaragePartCategoryRow = { id: string; name: string; hsnCode: string | null; defaultTaxRate: number | null; parts: number };
export type GaragePartBrandRow = { id: string; name: string; parts: number };
