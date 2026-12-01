import { asRole, expect, test } from "../support/test";
import { issueCounterSale } from "../support/flows";

asRole("accountant");

test("counter sale: issue an invoice for a part", async ({ page }) => {
  await issueCounterSale(page);
  await expect(page.getByText(/Wiper Blade 20/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Void" })).toBeVisible();
});
