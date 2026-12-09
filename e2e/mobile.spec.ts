import { expect, test } from "@playwright/test";
import { expectAccessible, startDemo } from "./helpers";

test("phones get a bottom tab bar and a single-column layout", async ({ page }) => {
  await startDemo(page);
  const tabs = page.getByRole("navigation", { name: "Sections" }).filter({ has: page.getByRole("link", { name: "Tracking" }) }).last();
  await expect(tabs).toBeVisible();
  await tabs.getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expectAccessible(page);
});
