import { asRole, expect, test } from "../support/test";
import { checkInVehicle, selectOption } from "../support/flows";

asRole("advisor");

test("return without repair from check-in", async ({ page }) => {
  const { registration } = await checkInVehicle(page);
  await page.getByRole("button", { name: "Return Without Repair" }).click();
  const dialog = page.getByRole("dialog", { name: /without repair\?$/ });
  await selectOption(page, dialog.getByRole("combobox", { name: "Reason" }), "Cost too high");
  await dialog.getByLabel("Note").fill("Customer will compare quotes first.");
  await dialog.getByRole("button", { name: "Mark RWR" }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/rwr");
  await expect(page.getByRole("row", { name: new RegExp(registration) }).first()).toBeVisible();
});
