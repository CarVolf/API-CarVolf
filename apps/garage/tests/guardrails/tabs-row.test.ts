import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT, sourceFiles } from "./files";

/*
 * Design system → TabsRow: on a page with tabs, the page's buttons sit on the tab row, never on
 * a row of their own under the title bar (PageHeader's `actions`), which costs a whole line of
 * white space. A page whose tabs live further down (inside a card, say) can opt out with
 * "// tabs-row: <reason>".
 */

const TAB_BAR = /<(TabsList|RouteTabs|SectionTabs|QueryTabs)\b|\bsectionTabs=/;

/** The PageHeader element's source, braces balanced, or null when the file has none. */
function pageHeader(src: string): string | null {
  const start = src.indexOf("<PageHeader");
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (depth === 0 && src.startsWith("/>", i)) return src.slice(start, i + 2);
  }
  return null;
}

export function headerActionsBesideTabs(src: string): boolean {
  if (/\/\/ tabs-row:/.test(src)) return false;
  const header = pageHeader(src);
  return Boolean(header && /\bactions=/.test(header) && TAB_BAR.test(src));
}

describe("tabs row guardrail", () => {
  it("flags header actions on a page with tabs, and accepts actions in a TabsRow", () => {
    expect(headerActionsBesideTabs(`<PageHeader title="Invoices" actions={<Button />} />\n<SectionTabs entry="billing" />`)).toBe(true);
    expect(headerActionsBesideTabs(`<PageHeader title="Invoices" />\n<TabsRow actions={<Button />}><SectionTabs entry="billing" className="mb-0" /></TabsRow>`)).toBe(false);
    expect(headerActionsBesideTabs(`<PageHeader title="Parts" actions={<Button />} />\n<Table />`)).toBe(false);
  });

  it("every page with tabs puts its buttons on the tab row", () => {
    const offenders = sourceFiles()
      .filter((f) => f.endsWith(".tsx"))
      .filter((f) => headerActionsBesideTabs(readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders, "Move these PageHeader actions into a TabsRow beside the tabs (docs/design/design-system.md → TabsRow):").toEqual([]);
  });
});
