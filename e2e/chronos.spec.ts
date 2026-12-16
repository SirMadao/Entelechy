import { expect, test } from "@playwright/test";

// 16:32 London on Wed 14 April 2027 (BST).
const T = new Date("2027-04-14T15:32:00Z");

test("plan a block and open it as a Google Calendar draft", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { opened: string[] }).opened = [];
    window.open = ((url: string) => { (window as unknown as { opened: string[] }).opened.push(url); return null; }) as typeof window.open;
  });
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  await expect(page.getByTestId("day")).toHaveText("Wed, 14 April 2027");
  await expect(page.getByLabel("Hours shown")).toHaveValue("2"); // 14:00 – 21:00 around now

  await page.getByRole("option", { name: /Past paper/ }).click();
  await expect(page.getByLabel("Duration")).toHaveValue("90");
  await page.getByLabel("Subject").selectOption("AQA Maths");
  await page.getByLabel("Start").fill("17:15");
  await page.getByLabel("Duration").selectOption("45");
  await page.getByRole("button", { name: "Open in Google Calendar ↗" }).click();
  await expect(page.getByRole("status").first()).toContainText("Added Past paper · AQA Maths at 17:15");

  const opened = await page.evaluate(() => (window as unknown as { opened: string[] }).opened);
  const url = new URL(opened[0]!);
  expect(url.searchParams.get("text")).toBe("Past paper · AQA Maths");
  expect(url.searchParams.get("dates")).toBe("20270414T161500Z/20270414T170000Z");

  // It stays on the plan after a reload, and can be removed.
  await page.reload();
  const block = page.getByRole("button", { name: /Past paper.*17:15 – 18:00/ });
  await expect(block).toBeVisible();
  await block.click();
  await page.getByRole("button", { name: "Remove from plan", exact: true }).click();
  await expect(block).toHaveCount(0);
});

test("tapping the day view sets the start time; days move with the arrows", async ({ page }) => {
  await page.clock.install({ time: T });
  await page.goto("/#/chronos");
  const track = page.getByTestId("track");
  const box = (await track.boundingBox())!;
  // 14:00–21:00 is 7 hours; a quarter past the 4th hour is 18:15.
  await track.click({ position: { x: box.width - 10, y: box.height * (4.25 / 7) + 2 } });
  await expect(page.getByLabel("Start")).toHaveValue("18:15");
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByTestId("day")).toHaveText("Thu, 15 April 2027");
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page.getByTestId("day")).toHaveText("Wed, 14 April 2027");
});
