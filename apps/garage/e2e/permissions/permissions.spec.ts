import type { Page } from "@playwright/test";
import { asRole, expect, pageAs, test } from "../support/test";
import { checkInVehicle, issueCounterSale } from "../support/flows";

/*
 * Permission-denied checks: a role without the right gets the no-access page on a direct URL
 * and doesn't see the navigation entry or the action. The server re-checks every action; these
 * tests cover what a person sees.
 */

async function expectNoAccess(page: Page, path: string, module: string) {
  await page.goto(path);
  await expect(page).toHaveURL(/\/no-access\?module=/);
  await expect(page.getByRole("heading", { name: `You don't have access to ${module}` })).toBeVisible();
}

function nav(page: Page) {
  return page.getByRole("navigation", { name: "Main" });
}

test.describe("Technician", () => {
  asRole("technician");

  test("lands on Job Sheets and can't open Invoices", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/job-sheets/);
    await expect(nav(page).getByRole("link", { name: "Invoices" })).toHaveCount(0);
    await expectNoAccess(page, "/invoices", "Invoices");
  });

  test("can't open Check-In or Payments", async ({ page }) => {
    await expectNoAccess(page, "/check-in", "Check-In");
    await expectNoAccess(page, "/payments", "Payments & Outstanding");
  });
});

test.describe("Accountant", () => {
  asRole("accountant");

  test("can't open Check-In, so New Check-In is never offered", async ({ page }) => {
    await page.goto("/overview");
    await expect(nav(page).getByRole("link", { name: "Check-In" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New Check-In" })).toHaveCount(0);
    await expectNoAccess(page, "/check-in", "Check-In");
  });

  test("can't open Job Sheets or Staff", async ({ page }) => {
    await expectNoAccess(page, "/job-sheets", "Job Sheets");
    await expectNoAccess(page, "/staff", "Staff");
  });
});

test.describe("QC Inspector", () => {
  asRole("qc");

  test("can't open Delivery or Invoices", async ({ page }) => {
    await expectNoAccess(page, "/delivery", "Vehicle Delivery");
    await expectNoAccess(page, "/invoices", "Invoices");
  });
});

test.describe("Service Advisor", () => {
  asRole("advisor");

  test("sees an issued invoice but not Void", async ({ page }) => {
    const accountant = await pageAs(page, "accountant");
    const url = await issueCounterSale(accountant);
    await accountant.context().close();

    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1, name: /^INV/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Void" })).toHaveCount(0);
  });

  test("job sheet is view-only: no Start Work", async ({ page }) => {
    const owner = await pageAs(page, "owner");
    const { jobId } = await checkInVehicle(owner);
    // Approve straight from the estimate so a job sheet exists.
    await owner.getByRole("button", { name: "Send to Estimate" }).click();
    await expect(owner).toHaveURL(new RegExp(`/estimates/new\\?job=${jobId}`));
    await owner.getByRole("button", { name: "Add Custom Service" }).click();
    await owner.getByRole("textbox", { name: /^Service name, line/ }).last().fill("Diagnosis");
    await owner.getByRole("textbox", { name: /^Price in rupees, line/ }).last().fill("500");
    const blank = owner.getByRole("combobox", { name: /^Service, line/ });
    if ((await blank.count()) > 0) await owner.getByRole("button", { name: "Remove service line 1" }).click();
    await owner.getByRole("button", { name: "Save & Send" }).click();
    await owner.getByRole("button", { name: "Approve", exact: true }).click();
    await owner.getByRole("dialog", { name: /^Approve EST-/ }).getByRole("button", { name: "Approve Estimate" }).click();
    const sheet = owner.getByRole("link", { name: /^WO-/ }).first();
    await expect(sheet).toBeVisible();
    const href = (await sheet.getAttribute("href"))!;
    await owner.context().close();

    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1, name: /^WO-/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start Work" })).toHaveCount(0);
  });

  test("can't open Staff or Settings", async ({ page }) => {
    await expectNoAccess(page, "/staff", "Staff");
    await expectNoAccess(page, "/settings", "Settings");
  });
});

test.describe("Garage users and the console", () => {
  asRole("owner");

  test("a Garage Admin opening /admin is sent to the garage app", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/overview/);
    await page.goto("/admin/garages");
    await expect(page).not.toHaveURL(/\/admin/);
  });
});

test.describe("CarVolf Admin limited to Garages", () => {
  asRole("areaAdmin");

  test("other console areas send them back to the console home", async ({ page }) => {
    await page.goto("/admin");
    const consoleNav = page.getByRole("navigation").first();
    await expect(consoleNav.getByRole("link", { name: "Garages" })).toBeVisible();
    await expect(consoleNav.getByRole("link", { name: "Plans" })).toHaveCount(0);
    for (const path of ["/admin/plans", "/admin/users", "/admin/master/vehicles"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin$/);
    }
    await page.goto("/admin/garages");
    await expect(page).toHaveURL(/\/admin\/garages$/);
  });

  test("the garage app isn't theirs", async ({ page }) => {
    await page.goto("/check-in");
    await expect(page).not.toHaveURL(/\/check-in/);
  });
});
