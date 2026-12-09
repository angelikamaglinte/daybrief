import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Start a fresh demo session (each test gets its own sample data). */
export async function startDemo(page: Page) {
  await page.goto("/signin");
  await page.getByRole("link", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Good (morning|afternoon|evening), Alex/ })).toBeVisible();
}

/** Fail on any WCAG 2.2 A/AA violation. */
export async function expectAccessible(page: Page) {
  await page.waitForLoadState("networkidle"); // let streamed sections finish
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} on ${page.url()}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 160)} (${n.any[0]?.message ?? ""})`).join(" | ")}`);
  expect(summary).toEqual([]);
}
