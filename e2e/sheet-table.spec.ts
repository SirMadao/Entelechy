import { expect, test } from "@playwright/test";

const T = new Date("2027-01-10T09:00:00Z");
const row = (n: number, section: string, title: string, more: object = {}) => ({ key: `k${n}`, subject: "aqa-7357", section, ref: "B", title, date: null, count: 0, difficulty: null, notes: "", ...more });

test("edit the revision Sheet inside Academy", async ({ page }) => {
  await page.clock.install({ time: T });
  const rows: Record<string, unknown>[] = [
    row(1, "Pure: Proof", "Proof by contradiction", { date: "2026-12-01", count: 1, difficulty: 2 }),
    row(2, "Pure: Algebra and Functions", "Partial fractions", { difficulty: 3 }),
    row(3, "Pure: Algebra and Functions", "Graph transformations", { date: "2027-01-08", count: 4, difficulty: 5, notes: "other" }),
  ];
  const edits: { key: string; change: object; seen: object }[] = [];
  let refuse = false;
  const table = () => ({ rows, url: "https://docs.google.com/spreadsheets/d/x/edit", ticked: 0, removed: 0 });
  await page.route("**/api/google/sheet/table", (r) => r.fulfill({ json: table() }));
  await page.route("**/api/google/sheet/edit", (r) => {
    if (refuse) return r.fulfill({ status: 412, json: { error: "That cell was changed in the Sheet a moment ago." } });
    const e = r.request().postDataJSON();
    edits.push(e);
    Object.assign(rows.find((x) => x.key === e.key)!, e.change);
    return r.fulfill({ json: table() });
  });
  await page.goto("/#/academy");
  await page.getByRole("button", { name: "Sheet →" }).click();
  const status = page.locator(".sheet-status [role=status]");
  await expect(status).toHaveText("Saved to Google Sheets");
  await expect(page.getByText("2 of 3 topics reviewed")).toBeVisible();

  // Views count their topics, and a section closes.
  await page.getByRole("button", { name: "21+ days ago 1" }).click();
  await expect(page.locator(".sheet-topic")).toHaveText(["Proof by contradiction"]);
  await page.getByRole("button", { name: "All 3" }).click();
  await page.getByRole("button", { name: "Pure: Algebra and Functions" }).click();
  await expect(page.locator(".sheet-topic")).toHaveCount(1);
  await page.getByRole("button", { name: "Pure: Algebra and Functions" }).click();

  // A cell is plain text until it is used.
  const cell = page.getByLabel("Reviews: Partial fractions");
  await expect(cell).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  await cell.focus();
  await expect(cell).not.toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  await cell.blur();

  await page.getByRole("button", { name: "Reviewed Partial fractions today" }).click();
  await expect(page.getByLabel("Last reviewed: Partial fractions")).toHaveValue("2027-01-10");
  await page.getByRole("button", { name: "Undo change to Partial fractions" }).click();
  await expect(page.getByLabel("Last reviewed: Partial fractions")).toHaveValue("");
  await page.getByLabel("Difficulty: Partial fractions").selectOption("4");
  const notes = page.getByLabel("Notes: Partial fractions");
  await notes.fill("cover-up rule");
  await notes.press("Enter");
  await expect.poll(() => edits.length).toBe(4);
  expect(edits).toEqual([
    { key: "k2", change: { date: "2027-01-10", count: 1 }, seen: { date: null, count: 0 } },
    { key: "k2", change: { date: null, count: 0 }, seen: { date: "2027-01-10", count: 1 } },
    { key: "k2", change: { difficulty: 4 }, seen: { difficulty: 3 } },
    { key: "k2", change: { notes: "cover-up rule" }, seen: { notes: "" } },
  ]);
  // Escape puts a cell back; a refused edit says why and shows the Sheet's value again.
  await notes.fill("no");
  await notes.press("Escape");
  await expect(notes).toHaveValue("cover-up rule");
  refuse = true;
  await page.getByLabel("Reviews: Proof by contradiction").fill("9");
  await page.getByLabel("Reviews: Proof by contradiction").press("Enter");
  await expect(page.getByRole("alert")).toContainText("changed in the Sheet");
  await expect(page.getByLabel("Reviews: Proof by contradiction")).toHaveValue("1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // Offline, the last copy is shown but can't be edited.
  await page.route("**/api/google/sheet/table", (r) => r.abort());
  await page.reload();
  await expect(status).toHaveText("Not connected: this is the last copy");
  await expect(page.getByLabel("Difficulty: Partial fractions")).toBeDisabled();
});
