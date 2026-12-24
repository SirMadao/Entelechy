import { expect, test } from "@playwright/test";
import { say, setup } from "./nexusVoice";

const small = ".nx-small";

test("Nexus changes the open Sheet by voice and takes it back", async ({ page }) => {
  const lines = await setup(page);
  const row = { key: "k1", subject: "aqa-7357", section: "Pure: Proof", ref: "A1", title: "Proof by contradiction", date: null, count: 0, difficulty: 2, notes: "" };
  const table = () => ({ rows: [row], url: "https://docs.google.com/spreadsheets/d/x/edit", ticked: 0, removed: 0 });
  await page.route("**/api/google/sheet/table", (r) => r.fulfill({ json: table() }));
  await page.route("**/api/google/sheet/edit", (r) => { Object.assign(row, r.request().postDataJSON().change); return r.fulfill({ json: table() }); });
  await say(page, "Hey Nexus open the revision sheet");
  const level = page.getByLabel("Difficulty: Proof by contradiction");
  await expect(level).toHaveValue("2");
  await say(page, "Hey Nexus rate proof by contradiction a four");
  await expect(level).toHaveValue("4");
  await expect.poll(() => lines.at(-1)).toBe("Proof by contradiction, difficulty 4, sir.");
  await expect(page.locator(small)).toHaveAttribute("data-phase", "Listening");
  await say(page, "undo that");
  await expect(level).toHaveValue("2");
});

test("a past paper that isn't in Academy yet opens ready to add, then is marked by voice", async ({ page }) => {
  const lines = await setup(page);
  await say(page, "Hey Nexus log maths paper two June 2023");
  await expect(page.getByLabel("Series", { exact: true })).toHaveValue("June 2023");
  await page.getByLabel("Question for new part").last().focus();
  await page.keyboard.type("1 4 quadratic");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Save mapping" }).click();
  await expect(page.getByRole("heading", { name: "How did you sit it?" })).toBeVisible();
  await say(page, "Hey Nexus log maths paper two June 2023");
  await expect.poll(() => lines.at(-1)).toMatch(/is logged as timed, sir/);
  await expect(page.locator(small)).toHaveAttribute("data-phase", "Listening");
  await say(page, "question one three marks");
  await expect(page.getByTestId("paper-score")).toHaveText("3");
  await expect.poll(() => lines.at(-1)).toBe("That's the whole paper, sir: 3 out of 4.");
});
