import { z } from "zod";
import { CUSTOM_SECTION, INSPECTION_ACTIONS, INSPECTION_CONDITIONS, INSPECTION_SECTIONS, INSPECTION_TYPES } from "../../config/checklists";
import { optionalText, requiredText } from "../../lib/validation";

/** One schema for the checklist page (client) and the save/complete actions (server). */

export const SECTION_KEYS: [string, ...string[]] = [CUSTOM_SECTION.key, ...INSPECTION_SECTIONS.map((s) => s.key)];
export const RESULTS = ["ok", "attention", "issue"] as const;
export const PRIORITIES = ["low", "medium", "high"] as const;
export const TYPE_KEYS = Object.keys(INSPECTION_TYPES) as [keyof typeof INSPECTION_TYPES, ...(keyof typeof INSPECTION_TYPES)[]];
const CONDITION_KEYS = Object.keys(INSPECTION_CONDITIONS) as [keyof typeof INSPECTION_CONDITIONS, ...(keyof typeof INSPECTION_CONDITIONS)[]];
const ACTION_KEYS = Object.keys(INSPECTION_ACTIONS) as [keyof typeof INSPECTION_ACTIONS, ...(keyof typeof INSPECTION_ACTIONS)[]];

export type InspectionResult = (typeof RESULTS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type InspectionType = (typeof TYPE_KEYS)[number];

const nullable = <T extends z.ZodType>(s: T) => s.nullable().optional().transform((v) => v ?? null);

export const inspectionItemSchema = z.object({
  section: z.enum(SECTION_KEYS),
  component: requiredText("the component name", 120),
  result: nullable(z.enum(RESULTS)),
  condition: nullable(z.enum(CONDITION_KEYS)),
  action: nullable(z.enum(ACTION_KEYS)),
  partId: nullable(z.uuid()),
  remarks: optionalText(500).transform((v) => v ?? null),
});

export const saveInspectionSchema = z.object({
  items: z.array(inspectionItemSchema).min(1, "Add at least one item.").max(200, "Keep the checklist under 200 items."),
});

export type InspectionItemInput = z.input<typeof inspectionItemSchema>;
export type InspectionItemValues = z.output<typeof inspectionItemSchema>;
export type SaveInspectionInput = z.input<typeof saveInspectionSchema>;

/** Send to Inspection dialog on the Check-In decision panel. */
export const startInspectionSchema = z.object({
  type: z.enum(TYPE_KEYS),
  priority: z.enum(PRIORITIES),
  inspectorStaffId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
});
export type StartInspectionInput = z.input<typeof startInspectionSchema>;
