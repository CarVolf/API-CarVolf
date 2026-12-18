import { MODULE_GROUPS, MODULES } from "@bms-carvolf/config/modules";

/** The side menu group a module sits in (Operations, Finance, ...), as the web's Garage Features page groups them. */
export function moduleGroup(key: string): { group: string; groupLabel: string } {
  const group = MODULES.find((m) => m.key === key)?.group ?? "garage";
  return { group, groupLabel: MODULE_GROUPS.find((g) => g.key === group)?.label ?? group };
}

const ORDER = new Map<string, number>(MODULE_GROUPS.map((g, i) => [g.key, i]));

/** Modules in the web's group order, keeping each group's own order. */
export const byGroup = <T extends { key: string }>(rows: T[]): T[] =>
  rows
    .map((r, i) => ({ r, i, g: ORDER.get(moduleGroup(r.key).group) ?? MODULE_GROUPS.length }))
    .sort((a, b) => a.g - b.g || a.i - b.i)
    .map((x) => x.r);
