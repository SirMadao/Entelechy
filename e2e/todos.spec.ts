import { expect, test, type Page } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");
const row = (page: Page, title: string) => page.getByTestId("todos").getByRole("listitem").filter({ hasText: title });

async function addTodo(page: Page, title: string) {
  await page.getByLabel(/^New to-do for/).fill(title);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(row(page, title)).toBeVisible();
}

test("a daily to-do is planned, ticked on Cockpit, and an unfinished one carries over", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("tab", { name: "Today" }).click();
  await addTodo(page, "Print papers");
  await addTodo(page, "Email Mr Shah");

  // Plan drafts it on the day view; a tap elsewhere moves the draft; saving keeps the to-do's name.
  await page.getByRole("button", { name: "Plan Print papers" }).click();
  await expect(page.locator(".selection h3")).toHaveText("Print papers");
  await page.getByLabel("Start").fill("17:15");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.getByRole("button", { name: /Print papers.*17:15 – 17:45/ })).toBeVisible();
  await expect(row(page, "Print papers").locator("time")).toHaveText("17:15");

  // Renaming it renames the coming block too. Changing the block keeps its link to the to-do.
  await row(page, "Print papers").getByRole("button", { name: "Print papers", exact: true }).click();
  await page.getByLabel("Rename Print papers").fill("Print two papers");
  await page.keyboard.press("Enter");
  const block = page.getByRole("button", { name: /Print two papers.*17:15 – 17:45/ });
  await expect(block).toBeVisible();
  await block.click();
  await page.getByLabel("Minutes").fill("45");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: /Print two papers.*17:15 – 18:00/ })).toBeVisible();
  await expect(row(page, "Print two papers").locator("time")).toHaveText("17:15");

  await page.goto("/#/cockpit");
  await page.getByRole("checkbox", { name: "Print two papers" }).click();
  await expect(page.getByTestId("todo-summary")).toContainText("Today 1/2");
  await expect(page.getByTestId("xp-today")).toHaveText("+5 today");

  await page.clock.setSystemTime(new Date("2027-04-15T08:00:00Z"));
  await page.goto("/#/chronos");
  await page.reload();
  await expect(page.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");
  await expect(row(page, "Email Mr Shah")).toContainText("carried");
  await expect(row(page, "Print two papers")).toHaveCount(0);
});

test("the weekly list starts fresh on Monday, with carry and drop", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("tab", { name: "This week" }).click();
  for (const t of ["Finish essay", "Tidy desk", "Two papers"]) await addTodo(page, t);
  await page.getByRole("checkbox", { name: "Two papers" }).click();
  await expect(page.getByTestId("todo-count")).toHaveText("1/3 done.");

  await page.clock.setSystemTime(new Date("2027-04-19T08:00:00Z"));
  await page.reload();
  const left = page.getByLabel("Left from last week");
  await expect(left).toContainText("2 left from before");
  await left.getByRole("button", { name: "Carry Finish essay" }).click();
  await expect(page.getByTestId("todo-count")).toHaveText("0/1 done.");
  await left.getByRole("button", { name: "Drop Tidy desk" }).click();
  await expect(left).toHaveCount(0);
  // Deletes can be undone for a few seconds.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(left).toContainText("Tidy desk");
});

test("drag a to-do onto the timeline", async ({ page, isMobile }) => {
  test.skip(isMobile, "touch screens use Plan");
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await page.getByRole("tab", { name: "Today" }).click();
  await addTodo(page, "Email Mr Shah");
  const track = (await page.getByTestId("track").boundingBox())!;
  const scroll = (await page.getByTestId("day-scroll").boundingBox())!;
  const y = scroll.y + 200;
  const slot = Math.floor(((y - track.y) / track.height) * 96) * 15;
  await row(page, "Email Mr Shah").dragTo(page.getByTestId("track"), { targetPosition: { x: 200, y: y - track.y } });
  const clock = `${String(Math.floor(slot / 60)).padStart(2, "0")}:${String(slot % 60).padStart(2, "0")}`;
  await expect(page.getByRole("button", { name: new RegExp(`Email Mr Shah.*DRAFT.*${clock}`) })).toBeVisible();
});

test("a long list scrolls inside its panel instead of covering the footer", async ({ page, isMobile }) => {
  test.skip(isMobile, "the phone layout stacks its panels");
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  const spill = () => page.evaluate(() =>
    document.querySelector(".chronos2 .selection")!.getBoundingClientRect().bottom - document.querySelector(".chronos2 .planner")!.getBoundingClientRect().bottom);
  await expect.poll(spill).toBeLessThanOrEqual(1);
  await page.getByRole("tab", { name: "Today" }).click();
  for (let i = 1; i <= 8; i++) await addTodo(page, `Task number ${i}`);
  await expect.poll(spill).toBeLessThanOrEqual(1);
});

test("a to-do can be added from Cockpit", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/cockpit");
  const panel = page.locator(".todos-today");
  await expect(panel).toContainText("No to-dos for today.");
  await panel.getByLabel("New to-do for Today").fill("Print papers");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("checkbox", { name: "Print papers" })).toBeVisible();
  await expect(panel.getByLabel("New to-do for Today")).toHaveValue("");
  for (const title of ["Pack bag", "Call dentist", "Charge laptop"]) {
    await panel.getByLabel("New to-do for Today").fill(title);
    await page.keyboard.press("Enter");
  }
  // Three show at first, and the rest on request.
  await panel.getByRole("button", { name: "1 more to do" }).click();
  await expect(panel.getByRole("checkbox")).toHaveCount(4);
  await panel.getByRole("button", { name: "Show fewer" }).click();
  await expect(panel.getByRole("checkbox")).toHaveCount(3);
  await page.goto("/#/chronos");
  await page.getByRole("tab", { name: "Today" }).click();
  await expect(row(page, "Print papers")).toBeVisible();
});
