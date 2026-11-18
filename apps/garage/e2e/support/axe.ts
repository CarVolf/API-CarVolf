import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect } from "./test";

/*
 * WCAG 2.1 A/AA scan. Allow-list (documented false positives only):
 *  - nextjs-portal: the Next dev tools button exists only under `next dev`, never in a build.
 *  - Print documents (#gate-pass, [data-print-document]): fixed black-on-white paper layouts
 *    sized for A4/label printers; scanned for structure, not for colour contrast.
 */
const EXCLUDE = ["nextjs-portal"];

export async function expectNoA11yViolations(page: Page, opts: { print?: string } = {}) {
  // Scan the loaded page, not the streaming skeleton.
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  // Let entrance transitions settle so contrast isn't measured mid-fade.
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  for (const sel of EXCLUDE) builder = builder.exclude(sel);
  const results = await builder.analyze();
  let violations = results.violations;
  if (opts.print) {
    violations = violations
      .map((v) => (v.id === "color-contrast" ? { ...v, nodes: v.nodes.filter((n) => !n.target.join(" ").includes(opts.print!)) } : v))
      .filter((v) => v.nodes.length > 0);
  }
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.slice(0, 5).map((n) => `    ${n.target.join(" ")}  ${n.failureSummary?.split("\n").slice(1, 2).join("") ?? ""}`).join("\n")}`);
  expect(summary, `axe violations on ${page.url()}`).toEqual([]);
}
