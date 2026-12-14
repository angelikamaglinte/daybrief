import { expect, test } from "@playwright/test";
import { expectAccessible, startDemo } from "./helpers";

test("visitors without a session are sent to sign in", async ({ page }) => {
  await page.goto("/jobs");
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expectAccessible(page);
});

test("the three briefs show the right parts of the day", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("link", { name: "Morning brief" }).click();
  // Scope to #main: while a Suspense section streams in, Next keeps a hidden copy outside it.
  const main = page.locator("#main");
  await expect(main.getByText("Today’s schedule")).toBeVisible();
  await expect(main.getByText("Needs your reply")).toBeVisible();
  await expect(main.getByText("Interview confirmation: Frontend Developer")).toBeVisible();
  await expect(page.getByText("You appeared in 12 searches")).toHaveCount(0); // automated mail filtered out
  await expect(main.getByText(/^Big one first:/)).toBeVisible();

  await page.waitForLoadState("networkidle"); // wait for the morning sections to finish streaming
  await page.getByRole("link", { name: "Evening brief" }).click();
  await expect(page).toHaveURL(/p=evening/);
  await expect(page.getByRole("heading", { name: "Good evening, Alex" })).toBeVisible();
  await expect(main.getByText("Tomorrow", { exact: true })).toBeVisible();
  await expect(main.getByText("Done today", { exact: true })).toBeVisible();
  await expect(main.getByText("Technical interview: Neo Financial").first()).toBeVisible();
});

test("tasks: add one, and a repeating task moves to its next date when ticked", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Tasks" }).click();
  await page.getByLabel("What needs doing").fill("Email accountant about GST");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Task added")).toBeVisible();
  await expect(page.getByText("Email accountant about GST")).toBeVisible();

  const timesheet = page.getByRole("listitem").filter({ hasText: "Submit weekly timesheet on QuickBooks" });
  await timesheet.getByRole("checkbox").click();
  await expect(page.getByText(/^Done\. Next one is due/)).toBeVisible();
  await expect(timesheet).toContainText("last done today");
  await expectAccessible(page);
});

test("jobs: analytics, and adding one by hand counts it", async ({ page }) => {
  await startDemo(page);
  await page.goto("/jobs");
  const main = page.locator("#main");
  await expect(main.getByRole("heading", { name: "Funnel" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "By platform" })).toBeVisible();
  await expect(main.getByRole("cell", { name: "Greenhouse", exact: true }).first()).toBeVisible();
  const applied = main.getByText(/^\d+$/).first();
  const before = Number(await applied.textContent());
  await page.getByText("Add one by hand, or change your goal").click();
  await page.getByLabel("Company", { exact: true }).last().fill("Arcurve");
  await page.getByLabel("Role", { exact: true }).last().fill("React Developer");
  await page.getByText("Counts toward PR (TEER 0–3)").click();
  await page.getByRole("button", { name: "Log application" }).click();
  await expect(page.getByText("Logged React Developer at Arcurve")).toBeVisible();
  await expect(applied).toHaveText(String(before + 1));
  await expect(page.getByRole("cell", { name: /^React Developer/ })).toBeVisible();
  await expectAccessible(page);
});

test("jobs: fix an application the Gmail reader wasn't sure about", async ({ page }) => {
  await startDemo(page);
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Check 2 applications" })).toBeVisible();
  const row = page.locator("li").filter({ has: page.getByRole("button", { name: "Not an application" }) }).first();
  await row.getByLabel("Company").fill("Pason");
  await row.getByLabel("Role").fill("QA Analyst");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved QA Analyst at Pason")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check 1 application" })).toBeVisible();
});

test("PR: import an agent export", async ({ page }) => {
  await startDemo(page);
  await page.goto("/pr");
  await page.getByLabel("Paste your agent's export").fill(
    '```json\n{"roles":[{"title":"Data analysts","noc":"21223","teer":1}],"keyDates":[{"label":"CELPIP booked","date":"2027-02-01"}]}\n```'
  );
  await page.getByRole("button", { name: "Import" }).click();
  await expect(page.getByText("Imported 2 items.")).toBeVisible();
  await expect(page.getByText("Data analysts")).toBeVisible();
  const step = page.getByRole("checkbox", { name: "Book and take a language test (CELPIP-General or IELTS General)" });
  await step.click();
  await expect(step).toBeChecked();
  await expectAccessible(page);
});

test("tracking: PGWP countdown, CEC hours and adding a date", async ({ page }) => {
  await startDemo(page);
  await page.goto("/tracking");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/\d+ days left on your PGWP/);
  await expect(page.getByText("Self-employed", { exact: true })).toBeVisible(); // contract work doesn't count
  await page.getByLabel("What").fill("Passport renewal appointment");
  await page.getByLabel("Date", { exact: true }).fill("2027-03-01");
  await page.getByRole("button", { name: "Add date" }).click();
  await expect(page.getByText("Passport renewal appointment")).toBeVisible();
  await expectAccessible(page);
});

test("leads: save a lead, then mark it applied and it moves to Applications", async ({ page }) => {
  await startDemo(page);
  await page.goto("/jobs?tab=leads");
  await expect(page.getByText("Check these")).toBeVisible();
  const row = page.getByRole("row", { name: /QA Analyst/ });
  await row.getByRole("button", { name: /^Save QA Analyst/ }).click();
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: /^Saved \(2\)/ }).click();
  await page.getByRole("row", { name: /QA Analyst/ }).getByRole("button", { name: /^Applied QA Analyst/ }).click();
  await expect(page.getByText("Logged QA Analyst at Chinook Logistics")).toBeVisible();
  await page.goto("/jobs?q=Chinook");
  await expect(page.getByRole("cell", { name: "Chinook Logistics", exact: true })).toBeVisible();
  await expectAccessible(page);
});

test("routines: the schedule, past results and the search profile", async ({ page }) => {
  await startDemo(page);
  await page.goto("/routines");
  await expect(page.getByText("Daily job search").first()).toBeVisible();
  await expect(page.getByText("Mon–Sat")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Still waiting on you · 3" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Run now/ }).first()).toBeDisabled(); // routines don't run in the demo
  await page.getByRole("button", { name: /^Add task ?: Confirm Thursday interview/ }).click();
  await expect(page.getByText("Task added")).toBeVisible();
  await page.getByLabel("Minimum salary").fill("70000");
  await page.getByRole("button", { name: "Save search profile" }).click();
  await expect(page.getByText("Search profile saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Minimum salary")).toHaveValue("70000");
  await expectAccessible(page);
});

test("the scheduler endpoint refuses calls without the cron secret", async ({ request }) => {
  expect((await request.get("/api/cron")).status()).toBe(401);
  expect((await request.get("/api/cron", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
});

test("today: add a task from the Due card", async ({ page }) => {
  await startDemo(page);
  await page.goto("/?p=morning");
  const due = page.locator("[data-slot=card]").filter({ has: page.getByText("Due today", { exact: true }) });
  await due.getByLabel("New task for today").fill("Email the recruiter");
  await due.getByRole("button", { name: "Add" }).click();
  await expect(due.getByText("Email the recruiter")).toBeVisible();
  await expect(due.getByLabel("New task for today")).toHaveValue("");
});

test("habits: tick one off, untick a mistake, and add a new habit", async ({ page }) => {
  await startDemo(page);
  const habits = page.locator("[data-slot=card]").filter({ has: page.getByText("Habits", { exact: true }) });
  await expect(habits.getByRole("checkbox", { name: "Learning Java: mark done today" })).toHaveAttribute("aria-checked", "false");
  await habits.getByRole("checkbox", { name: "Learning Java: mark done today" }).click();
  await expect(habits.getByRole("checkbox", { name: /Learning Java: done today/ })).toHaveAttribute("aria-checked", "true");
  await expect(habits.getByText("6 of 6 done today")).toBeVisible();
  // A mis-tap is one more tap to undo.
  await habits.getByRole("checkbox", { name: /Learning Java: done today/ }).click();
  await expect(habits.getByRole("checkbox", { name: "Learning Java: mark done today" })).toHaveAttribute("aria-checked", "false");
  await expect(habits.getByRole("checkbox", { name: /Opened DayBrief: this one counts by itself/ })).toHaveAttribute("aria-checked", "true");
  await habits.getByLabel("New habit").fill("Read 20 minutes");
  await habits.getByRole("button", { name: "Add" }).click();
  await expect(habits.getByRole("checkbox", { name: "Read 20 minutes: mark done today" })).toBeVisible();
});

test("topics: add a list to a streak, and striking one through counts the streak today", async ({ page }) => {
  await startDemo(page);
  await page.goto("/topics");
  const java = page.locator("[data-slot=card]").filter({ has: page.getByRole("heading", { name: /^Learning Java/ }) });
  await page.getByLabel("Topics (one per line, or paste a list)").fill("- Interfaces vs abstract classes\n- Exceptions");
  await page.getByLabel("Streak").click();
  await page.getByRole("option", { name: "Learning Java" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(java.getByText("Exceptions", { exact: true })).toBeVisible();
  await java.getByRole("checkbox", { name: "Strike through Streams: map, filter, collect" }).click();
  await expect(java.getByRole("checkbox", { name: /Streams: map, filter, collect: done/ })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("checkbox", { name: /Learning Java: done from a topic/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Next: Generics and wildcards")).toBeVisible();
});

test("resources: links are grouped by category, and a new one joins its group", async ({ page }) => {
  await startDemo(page);
  await page.goto("/resources");
  await expect(page.getByRole("heading", { name: /French learning/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /NeetCode/ })).toHaveAttribute("href", "https://neetcode.io/");
  await page.getByRole("button", { name: "Add link" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Side project");
  await sheet.getByLabel("Link").fill("https://side-project.example.com");
  await sheet.getByLabel("Category").fill("Startup apps");
  await sheet.getByRole("button", { name: "Add link" }).click();
  await expect(page.locator("#startup-apps").getByRole("link", { name: /Side project/ })).toBeVisible();
});

test("prompts: save one, find it by search and copy it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await startDemo(page);
  await page.goto("/prompts");
  await page.getByRole("button", { name: "New prompt" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill("Mock interview");
  await sheet.getByLabel("Category").fill("Job search");
  await sheet.getByLabel("Prompt").fill("Act as an interviewer for a junior developer role. Ask one question at a time.");
  await sheet.getByRole("button", { name: "Save prompt" }).click();
  await page.getByRole("searchbox", { name: "Search prompts" }).fill("interviewer");
  const card = page.getByRole("listitem").filter({ hasText: "Mock interview" });
  await expect(card).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "French conversation partner" })).toHaveCount(0);
  await card.getByRole("button", { name: "Copy prompt" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Act as an interviewer");
  await expect(card.getByRole("link", { name: /Open in ChatGPT/ })).toHaveAttribute("href", /^https:\/\/chatgpt\.com\/\?q=Act%20as/);
});

test.describe("dark mode", () => {
  test.use({ colorScheme: "dark" });
  test("every page is accessible in dark mode", async ({ page }) => {
  await startDemo(page);
  for (const path of ["/?p=morning", "/?p=afternoon", "/?p=evening", "/tasks", "/jobs", "/jobs?tab=leads", "/routines", "/pr", "/tracking", "/topics", "/resources", "/prompts"]) {
    await page.goto(path);
    await expectAccessible(page);
  }
  });
});

test("exiting the demo deletes it and returns to sign in", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Exit demo" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/signin$/);
});
