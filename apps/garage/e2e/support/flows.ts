import type { Page } from "@playwright/test";
import { expect, expectToast, RUN } from "./test";

/**
 * Check in one of the E2E fixture vehicles (registrations RJ-14-EE-…) that has no open job.
 * Returns the new Job ID and the registration.
 */
export async function checkInVehicle(page: Page, opts: { complaint?: string } = {}) {
  await page.goto("/check-in");
  await page.getByRole("button", { name: "New Check-In" }).click();
  const sheet = page.getByRole("dialog", { name: "New Check-In" });
  await sheet.getByRole("combobox", { name: "Find Vehicle" }).fill("RJ-14-EE");
  const free = sheet.getByRole("option").filter({ hasNotText: "Open job" }).first();
  await expect(free).toBeVisible();
  const registration = (await free.textContent())!.match(/RJ-14-EE-\d+/)![0];
  await free.getByRole("button").click();
  await sheet.getByLabel("Odometer (km)").fill("45210");
  await sheet.getByLabel("Complaint").fill(opts.complaint ?? `Grinding noise when braking (${RUN})`);
  await sheet.getByRole("button", { name: "Check In Vehicle" }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/[?&]job=/);
  const jobId = new URL(page.url()).searchParams.get("job")!;
  return { jobId, registration };
}

export { expectToast };

/** Type into a combobox and choose the option whose name matches. */
export async function pickOption(page: Page, combobox: ReturnType<Page["getByRole"]>, search: string, option: string | RegExp) {
  await combobox.click();
  await combobox.fill(search);
  await page.getByRole("option", { name: option }).first().click();
}

/** Choose an option in a select-style combobox (Base UI Select). */
export async function selectOption(page: Page, combobox: ReturnType<Page["getByRole"]>, option: string | RegExp) {
  await combobox.click();
  await page.getByRole("option", { name: option, exact: typeof option === "string" }).click();
}

/** Issue a counter-sale invoice for one part (needs invoices create). Returns the invoice URL. */
export async function issueCounterSale(page: Page, customer = "E2E Customer 16", part = { search: "WB-20", name: /Wiper Blade 20/ }) {
  await page.goto("/invoices/new");
  await page.getByRole("textbox", { name: "Customer", exact: true }).fill(customer);
  await page.getByRole("button", { name: new RegExp(customer) }).click();
  await expect(page.getByRole("button", { name: "Add Part" })).toBeEnabled();
  if ((await page.getByRole("combobox", { name: /^Part, line/ }).count()) === 0) await page.getByRole("button", { name: "Add Part" }).click();
  await pickOption(page, page.getByRole("combobox", { name: /^Part, line/ }).first(), part.search, part.name);
  await page.getByRole("button", { name: "Issue Invoice" }).click();
  const dialog = page.getByRole("dialog", { name: "Issue this invoice?" });
  await dialog.getByRole("button", { name: "Issue Invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: /^INV/ })).toBeVisible();
  return page.url();
}

// ---------- The service journey, one stage per helper (used by the flow and a11y specs) ----------

export async function sendToEstimate(page: Page, jobId: string) {
  await page.getByRole("button", { name: "Send to Estimate" }).click();
  await expect(page).toHaveURL(new RegExp(`/estimates/new\\?job=${jobId}`));
  await expect(page.getByRole("button", { name: "Add Service" })).toBeEnabled();
}

/** On the estimate builder: a catalogue service and an inventory part, then Save & Send. */
export async function buildAndSendEstimate(page: Page) {
  if ((await page.getByRole("combobox", { name: /^Service, line/ }).count()) === 0) await page.getByRole("button", { name: "Add Service" }).click();
  await pickOption(page, page.getByRole("combobox", { name: "Service, line 1" }), "Brake Repair", /Brake Repair/);
  await page.getByRole("button", { name: "Add Part" }).click();
  await pickOption(page, page.getByRole("combobox", { name: "Part, line 1" }), "BP-SW", /Front Brake Pads/);
  await page.getByRole("button", { name: "Save & Send" }).click();
  await expect(page.getByText("Awaiting Approval")).toBeVisible();
}

/** Approve the open estimate and go to the job sheet it creates. */
export async function approveEstimate(page: Page) {
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Approve EST-/ });
  await dialog.getByRole("button", { name: "Approve Estimate" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("link", { name: /^WO-/ }).first().click();
  await expect(page).toHaveURL(/\/job-sheets\/[0-9a-f-]+$/);
}

/** Start work, tick the Brake Repair task, mark work complete. */
export async function workJobSheet(page: Page) {
  await page.getByRole("button", { name: "Start Work" }).click();
  await page.getByRole("button", { name: /^Mark .*Brake Repair.* done$/ }).click();
  await expect(page.getByRole("button", { name: /^Mark .*Brake Repair.* not done$/ })).toBeVisible();
  await page.getByRole("button", { name: "Work Complete" }).click();
  const dialog = page.getByRole("dialog", { name: /^Send WO-.* to QC\?$/ });
  await dialog.getByRole("button", { name: "Work Complete" }).click();
  await expect(dialog).toBeHidden();
}

export async function openQc(page: Page, registration: string) {
  await page.goto("/qc");
  await page.getByRole("row", { name: new RegExp(registration) }).getByRole("link").first().click();
  await expect(page.getByRole("button", { name: "Pass All" })).toBeVisible();
}

export async function passQc(page: Page) {
  await page.getByRole("button", { name: "Pass All" }).click();
  const inspector = page.getByRole("combobox", { name: "Inspector" });
  if ((await inspector.textContent())?.includes("Choose")) await selectOption(page, inspector, /Test/);
  await page.getByRole("button", { name: "Pass QC" }).click();
  const dialog = page.getByRole("dialog", { name: /^Pass QC on / });
  await dialog.getByRole("button", { name: "Pass QC" }).click();
  await expect(dialog).toBeHidden();
}

/** On the delivery page: issue the invoice and record the full balance by UPI. */
export async function settleBill(page: Page) {
  await page.getByRole("button", { name: "Issue Invoice" }).click();
  await page.getByRole("button", { name: /^Record Payment/ }).click();
  const dialog = page.getByRole("dialog", { name: "Record Payment" });
  await dialog.getByRole("button", { name: "Full", exact: true }).click();
  await selectOption(page, dialog.getByRole("combobox", { name: "Method" }), "UPI");
  await dialog.getByRole("button", { name: "Record Payment" }).click();
  await expect(dialog).toBeHidden();
  // The bill tag, not the "Paid" row of the amounts list.
  await expect(page.locator("[data-slot=badge]").getByText("Paid", { exact: true })).toBeVisible();
}

export const HANDOVER_CHECKS = ["Vehicle washed and cleaned", "Customer belongings returned", "Old parts handed over", "Keys and service documents handed over"];

export async function tickHandover(page: Page) {
  for (const label of HANDOVER_CHECKS) {
    const box = page.getByRole("checkbox", { name: label });
    await box.click();
    await expect(box).toBeChecked();
  }
}

/** Fill and issue the gate pass; returns its number (GP-YYYY-NNNN) and the OTP shown once to the desk. */
export async function issueGatePass(page: Page): Promise<{ number: string; otp: string }> {
  await selectOption(page, page.getByRole("combobox", { name: "ID Shown" }), "Driving Licence");
  await page.getByLabel("ID Last 4 Characters").fill("4821");
  await selectOption(page, page.getByRole("combobox", { name: "Fuel Out" }), "½");
  await page.getByRole("button", { name: "Issue Gate Pass" }).click();
  await expectToast(page, /issued\. Give the receiver the OTP on screen\./);
  const text = await page.getByText(/GP-\d{4}-\d+/).first().textContent();
  const otp = (await page.locator("[data-gate-otp]").textContent())!.trim();
  expect(otp).toMatch(/^\d{6}$/);
  return { number: text!.match(/GP-\d{4}-\d+/)![0], otp };
}
