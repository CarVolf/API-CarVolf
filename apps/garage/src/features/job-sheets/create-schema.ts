import { z } from "zod";
import { serviceOrderSchema } from "@/features/check-in/schemas";
import { checkLines, linesShape } from "@/features/estimates/schemas";
import { dateOnly } from "./schemas";

/**
 * Create Service Order (one page): vehicle and visit (the check-in fields plus engineer and
 * expected delivery) with the services, parts and charges the estimate builder uses. Lines are
 * optional; more can be added on the Service Order afterwards.
 */
export const createServiceOrderSchema = serviceOrderSchema
  .extend({ ...linesShape, expectedDate: dateOnly })
  .superRefine((v, ctx) => checkLines(v, ctx, { noun: "Service Order", requireOne: false }));

export type CreateServiceOrderInput = z.input<typeof createServiceOrderSchema>;
export type CreateServiceOrderValues = z.output<typeof createServiceOrderSchema>;
