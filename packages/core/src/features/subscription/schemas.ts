import { z } from "zod";
import { BILLING_CYCLES } from "./rules";

/** Garage-side Switch Plan; shared by the plan cards (client) and the action (server). */
export const switchPlanSchema = z.object({
  planId: z.uuid("Choose a plan."),
  cycle: z.enum(BILLING_CYCLES),
});
export type SwitchPlanInput = z.input<typeof switchPlanSchema>;
