import { MODULE_GROUPS, MODULES, type ModuleDef, type ModuleGroup, type ModuleKey } from "@/config/modules";
import { NAV_ENTRIES, type NavEntry, type NavIconKey } from "@/config/navigation";

/** One sidebar item as Garage Features lists it, with the switches on its pages. */
export type MenuEntry = {
  key: string;
  label: string;
  icon: NavIconKey;
  /** The page's switches in tab order; a feature switch follows the screen it sits on. */
  options: ModuleKey[];
  /** Other sidebar items that open these modules' screens (Inventory → Purchase Orders). */
  alsoIn: string[];
};

export type MenuGroup = { key: ModuleGroup; label: string; entries: MenuEntry[] };

const isFeature = (m: ModuleDef) => Boolean(m.feature);

/**
 * Garage Features laid out like the garage's side menu: menu category → sidebar item → the
 * screens and feature switches inside it. Each module shows once. A sidebar item that is one
 * screen inside another item's module (Purchase Orders) gets no switches of its own; the owning
 * item names it instead. A module no item claims (a later-release screen) gets its own item,
 * as `buildNav` does. No UI imports, so tests can load it.
 */
export function featureMenu(): MenuGroup[] {
  const defs: readonly ModuleDef[] = MODULES;
  const byKey = new Map(defs.map((m) => [m.key, m]));
  const entries = NAV_ENTRIES as readonly NavEntry[];
  const placed = new Set<string>();

  // Feature switches, by the screen they sit on.
  const childrenOf = new Map<string, ModuleKey[]>();
  for (const m of defs) {
    if (isFeature(m) && m.parent && byKey.has(m.parent)) childrenOf.set(m.parent, [...(childrenOf.get(m.parent) ?? []), m.key as ModuleKey]);
  }

  // Sidebar items that only open a screen inside another item's module.
  const screenEntries = entries.filter((e) => e.href);

  function optionsFor(modules: readonly string[]): ModuleKey[] {
    const out: ModuleKey[] = [];
    for (const k of modules) {
      if (placed.has(k) || !byKey.has(k)) continue;
      placed.add(k);
      out.push(k as ModuleKey);
      for (const c of childrenOf.get(k) ?? []) {
        if (placed.has(c)) continue;
        placed.add(c);
        out.push(c);
      }
    }
    return out;
  }

  return MODULE_GROUPS.map((g) => {
    const list: MenuEntry[] = [];
    for (const e of entries) {
      if (e.group !== g.key || e.href) continue;
      // Tab order first (Check-In … Completed Jobs), then any module the tabs leave out.
      const tabKeys = (e.tabs ?? []).filter((t): t is ModuleKey => typeof t === "string");
      const options = optionsFor([...tabKeys, ...e.modules]);
      if (options.length === 0) continue;
      const alsoIn = screenEntries.filter((s) => s.modules.some((k) => options.includes(k))).map((s) => s.label);
      list.push({ key: e.key, label: e.label, icon: e.icon ?? options[0]!, options, alsoIn });
    }
    for (const m of defs) {
      if (m.group !== g.key || placed.has(m.key) || (isFeature(m) && m.parent)) continue;
      const options = optionsFor([m.key]);
      list.push({ key: m.key, label: m.label, icon: m.key as ModuleKey, options, alsoIn: [] });
    }
    return { key: g.key, label: g.label, entries: list };
  }).filter((g) => g.entries.length > 0);
}
