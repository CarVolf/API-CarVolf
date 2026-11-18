import { asRole, expect, RUN, test } from "../support/test";
import { checkInVehicle, pickOption, sendToEstimate } from "../support/flows";

asRole("owner");

test("customer sheet: closing with unsaved edits asks first", async ({ page }) => {
  await page.goto("/customers");
  await page.getByRole("textbox", { name: "Search" }).fill("E2E Customer 3");
  await expect(page).toHaveURL(/[?&]q=E2E/);
  await page.getByRole("row").filter({ hasText: "E2E-0003" }).click();
  await expect(page).toHaveURL(/\/customers\/[0-9a-f-]+$/);

  const sheet = page.getByRole("dialog", { name: "Edit Customer" });
  const prompt = page.getByRole("dialog", { name: "Discard changes?" });

  await test.step("a clean sheet closes without asking", async () => {
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(prompt).toBeHidden();
  });

  const note = `Prefers a morning drop-off (${RUN})`;
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await sheet.getByLabel("Notes").fill(note);

  await test.step("Escape asks; Keep Editing keeps the sheet and the text", async () => {
    await page.keyboard.press("Escape");
    await expect(prompt).toBeVisible();
    await expect(prompt.getByRole("button", { name: "Keep Editing" })).toBeFocused();
    await prompt.getByRole("button", { name: "Keep Editing" }).click();
    await expect(prompt).toBeHidden();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel("Notes")).toHaveValue(note);
  });

  await test.step("Cancel asks; Discard Changes closes the sheet", async () => {
    await sheet.getByRole("button", { name: "Cancel" }).click();
    await expect(prompt).toBeVisible();
    await prompt.getByRole("button", { name: "Discard Changes" }).click();
    await expect(sheet).toBeHidden();
    await expect(prompt).toBeHidden();
  });
});

test("estimate builder: leaving asks, saving doesn't", async ({ page }) => {
  test.setTimeout(240_000);
  const { jobId } = await checkInVehicle(page);
  await sendToEstimate(page, jobId);
  const builder = page.url();
  const prompt = page.getByRole("dialog", { name: "Discard changes?" });

  await page.getByLabel("Notes").fill(`Quote valid with customer's own oil (${RUN})`);

  await test.step("a sidebar link asks; Keep Editing stays", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
    await expect(prompt).toBeVisible();
    await prompt.getByRole("button", { name: "Keep Editing" }).click();
    await expect(prompt).toBeHidden();
    expect(page.url()).toBe(builder);
  });

  await test.step("Back asks too", async () => {
    // Not page.goBack(): it waits for a navigation that the guard cancels.
    await page.evaluate(() => history.back());
    await expect(prompt).toBeVisible();
    await prompt.getByRole("button", { name: "Keep Editing" }).click();
    await expect(prompt).toBeHidden();
    await expect(page).toHaveURL(builder);
    await expect(page.getByLabel("Notes")).toHaveValue(/customer's own oil/);
  });

  await test.step("Save as Draft goes to the estimate without asking", async () => {
    if ((await page.getByRole("combobox", { name: /^Service, line/ }).count()) === 0) await page.getByRole("button", { name: "Add Service" }).click();
    await pickOption(page, page.getByRole("combobox", { name: "Service, line 1" }), "Brake Repair", /Brake Repair/);
    await page.getByRole("button", { name: "Save as Draft" }).click();
    await expect(page).toHaveURL(/\/estimates\/[0-9a-f-]+$/);
    await expect(prompt).toBeHidden();
  });
});
