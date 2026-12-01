import { CURRENT_RELEASE, MODULE_GROUPS, MODULES, type ModuleDef, type ModuleGroup, type ModuleKey } from "@bms-carvolf/config/modules";
import { NAV_ENTRIES, type NavEntry, type NavIconKey } from "@bms-carvolf/config/navigation";

/** One sidebar item as Garage Features lists it, with the switches on its pages. */
export type MenuEntry = {
  key: string;
  label: string;
  icon: NavIconKey;
  /** The page's switches in tab order; a feature switch follows the screen it sits on. */
  options: ModuleKey[];
  /** Other sidebar items that open these modules' screens (Inventory → Purchase Orders). */
  alsoIn: string[];
  /** A sidebar item that is one screen inside another item's module: that item's label (Purchase Orders → Inventory). */
  sharedWith: string | null;
};

export type MenuGroup = { key: ModuleGroup | "later"; label: string; entries: MenuEntry[] };

const isFeature = (m: ModuleDef) => Boolean(m.feature);

/**
 * Garage Features laid out exactly like the garage's side menu: menu category → sidebar item →
 * the screens and feature switches inside it, for modules built in this release (the ones the
 * sidebar can show). Each switch belongs to one item; a sidebar item that is one screen inside
 * another item's module (Purchase Orders) is listed too, showing that item's switch. Modules
 * from later releases follow in their own group, so plans can be set up ahead of them.
 * No UI imports, so tests can load it.
 */
export function featureMenu(): MenuGroup[] {
  const defs: readonly ModuleDef[] = MODULES;
  const byKey = new Map(defs.map((m) => [m.key, m]));
  const entries = NAV_ENTRIES as readonly NavEntry[];
  const placed = new Set<string>();
  const released = (k: string) => (byKey.get(k)?.release ?? Infinity) <= CURRENT_RELEASE;

  // Feature switches, by the screen they sit on.
  const childrenOf = new Map<string, ModuleKey[]>();
  for (const m of defs) {
    if (isFeature(m) && m.parent && byKey.has(m.parent)) childrenOf.set(m.parent, [...(childrenOf.get(m.parent) ?? []), m.key as ModuleKey]);
  }

  // Sidebar items that only open a screen inside another item's module.
  const screenEntries = entries.filter((e) => e.href);
  const ownerOf = (k: string) => entries.find((e) => !e.href && e.modules.includes(k as ModuleKey));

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

  function entryFor(e: NavEntry, keep: (k: string) => boolean): MenuEntry | null {
    // Tab order first (Check-In … Completed Jobs), then any module the tabs leave out.
    const tabKeys = (e.tabs ?? []).filter((t): t is ModuleKey => typeof t === "string");
    const options = optionsFor([...tabKeys, ...e.modules].filter(keep));
    if (options.length === 0) return null;
    const alsoIn = screenEntries.filter((s) => s.modules.some((k) => options.includes(k))).map((s) => s.label);
    return { key: e.key, label: e.label, icon: e.icon ?? options[0]!, options, alsoIn, sharedWith: null };
  }

  const groups: MenuGroup[] = MODULE_GROUPS.map((g) => {
    const list: MenuEntry[] = [];
    for (const e of entries) {
      if (e.group !== g.key) continue;
      if (e.href) {
        const options = e.modules.filter(released);
        const owner = options.length ? ownerOf(options[0]!) : undefined;
        if (owner) list.push({ key: e.key, label: e.label, icon: e.icon ?? options[0]!, options: [...options], alsoIn: [], sharedWith: owner.label });
        continue;
      }
      const entry = entryFor(e, released);
      if (entry) list.push(entry);
    }
    // A released module no sidebar item claims gets its own item, as `buildNav` does.
    for (const m of defs) {
      if (m.group !== g.key || placed.has(m.key) || !released(m.key) || (isFeature(m) && m.parent)) continue;
      list.push({ key: m.key, label: m.label, icon: m.key as ModuleKey, options: optionsFor([m.key]), alsoIn: [], sharedWith: null });
    }
    return { key: g.key, label: g.label, entries: list };
  });

  // Later releases: the rest, by sidebar item and then on their own.
  const later: MenuEntry[] = [];
  for (const e of entries) {
    if (e.href) continue;
    const entry = entryFor(e, () => true);
    if (entry) later.push(entry);
  }
  for (const m of defs) {
    if (placed.has(m.key) || (isFeature(m) && m.parent)) continue;
    later.push({ key: m.key, label: m.label, icon: m.key as ModuleKey, options: optionsFor([m.key]), alsoIn: [], sharedWith: null });
  }
  groups.push({ key: "later", label: "Later Releases", entries: later });

  return groups.filter((g) => g.entries.length > 0);
}
