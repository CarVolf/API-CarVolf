import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { storageState, type RoleKey } from "./accounts";
import { BASE_URL } from "./config";

/** Short id unique to this test run, for names and notes the tests type. */
export const RUN = Date.now().toString(36).slice(-5).toUpperCase();

export const test = base;
export { expect };

/** Run the test (or describe block) signed in as this role. */
export function asRole(role: RoleKey) {
  test.use({ storageState: storageState(role) });
}

/** A browser context for another role inside the same test (e.g. technician after advisor). */
export async function pageAs(page: Page, role: RoleKey): Promise<Page> {
  const browser = page.context().browser()!;
  const ctx = await browser.newContext({ storageState: storageState(role), viewport: page.viewportSize() ?? undefined, locale: "en-IN", timezoneId: "Asia/Kolkata", baseURL: BASE_URL });
  return ctx.newPage();
}

/** The toast region (sonner). */
export function toast(page: Page): Locator {
  return page.getByRole("region", { name: /Notifications/ });
}

/** Wait for a success toast containing `text`. */
export async function expectToast(page: Page, text: string | RegExp) {
  await expect(toast(page).getByText(text).first()).toBeVisible();
}

/** True when the page has no horizontal scroll. */
export async function hasNoHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}
