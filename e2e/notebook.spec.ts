import { expect, test, type Page } from "@playwright/test";

const NOW = new Date("2027-02-10T18:00:00Z");
const nb = (page: Page) => page.locator(".nb-main");
const go = async (page: Page, more = "") => { await page.goto(`/#/skills?skill=chess${more}`); await expect(page.locator(".skills .panel:visible").first()).toBeVisible(); };
const dialog = (page: Page) => page.locator("dialog.sk-dialog");
const text = (page: Page) => page.getByRole("textbox", { name: "Page text" });
async function shot(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (!process.env.SKILLS_SHOTS) return;
  await page.evaluate(() => { document.documentElement.dataset.motion = "reduced"; });
  await page.screenshot({ path: `${process.env.SKILLS_SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
}

test("pages are written freely, linked to each other and kept", async ({ page }) => {
  await go(page, "&view=notes");
  await shot(page, "nb-empty");
  await nb(page).getByRole("link", { name: /^Openings/ }).click();
  await nb(page).getByRole("link", { name: "New page" }).click();
  await nb(page).getByLabel("Title").fill("Italian Game");
  await text(page).fill("## Main idea\n1. e4 e5 2. Nf3 Nc6 3. Bc4\nAim at f7. Next: ");
  await text(page).press("End");
  await text(page).pressSequentially("[[Two kn");
  await nb(page).getByRole("button", { name: "New page “Two kn”" }).waitFor();
  await text(page).pressSequentially("ights");
  await text(page).press("Enter");
  await expect(text(page)).toHaveValue(/Next: \[\[Two knights\]\]$/);
  await nb(page).getByRole("button", { name: "Done writing" }).click();
  await expect(nb(page).getByRole("heading", { name: "Main idea" })).toBeVisible();
  await expect(nb(page).getByText("1. e4 e5 2. Nf3 Nc6 3. Bc4")).toBeVisible();
  // The link makes its page, in the same section, and the new page knows who links to it.
  await nb(page).getByRole("link", { name: "Two knights" }).click();
  await expect(nb(page).getByLabel("Title")).toHaveValue("Two knights");
  await expect(nb(page).getByLabel("Section")).toHaveValue(/.+/);
  await text(page).fill("Black hits e4.");
  await nb(page).getByLabel("Title").fill("Two Knights Defence");
  await nb(page).getByRole("button", { name: "Done writing" }).click();
  await expect(page.getByText("✓ Saved")).toBeVisible();
  // Renaming it moved the link.
  await expect(page.getByRole("region", { name: "Linked from" }).getByText("Italian Game")).toBeVisible();
  await page.reload();
  await expect(nb(page).getByText("Black hits e4.")).toBeVisible();
  await page.getByRole("region", { name: "Linked from" }).getByRole("link", { name: "Italian Game" }).click();
  await expect(nb(page).getByRole("link", { name: "Two Knights Defence" })).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete page" }).click();
  await expect(nb(page).getByRole("link", { name: "Two Knights Defence" })).toBeVisible();
  await expect(nb(page).getByRole("link", { name: "Italian Game" })).toHaveCount(0);
});

test("sections are Dan's to add, rename, move and delete, and their pages stay", async ({ page }) => {
  await go(page, "&view=notes");
  await nb(page).getByRole("button", { name: "Add section" }).click();
  await dialog(page).getByLabel("Section name").fill("Traps");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await nb(page).getByRole("link", { name: /^Traps/ }).click();
  await page.getByRole("button", { name: "Move up" }).click();
  await page.getByRole("button", { name: "Rename section" }).click();
  await dialog(page).getByLabel("Section name").fill("Sneaky traps");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: "Sneaky traps" })).toBeVisible();
  await nb(page).getByRole("link", { name: "New page" }).click();
  await text(page).fill("Fishing pole");
  await page.getByRole("link", { name: "All sections" }).first().click();
  await expect(nb(page).locator(".nb-sections strong")).toHaveText(["Roadmap", "Openings", "Middlegames", "Endgames", "Tactics and patterns", "Repertoire", "Sneaky traps", "Game reviews"]);
  await nb(page).getByRole("link", { name: /^Sneaky traps/ }).click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete section" }).click();
  await nb(page).getByRole("link", { name: /^No section/ }).click();
  await expect(nb(page).getByRole("link", { name: "Fishing pole" })).toBeVisible();
});

test("a roadmap file is added, its boxes tick and its bar fills", async ({ page }) => {
  await go(page, "&view=notes");
  const file = "---\nsection: Roadmap\n---\n> **The goal**\n> Win more *and* know why.\n\n{progress}\n\n## Weekly routine\n| Habit | How much |\n|---|---|\n| Puzzles | 15 min, most days |\n| Review a loss | Log it in [[Game log]] |\n\n---\n## Stage 1\n- [ ] Check every move for loose pieces\n- [ ] Learn the basic mates\n- [x] Play slower games\n- [ ] Read [a guide](https://example.com/guide)\n";
  await page.getByLabel("Pages to add").setInputFiles([{ name: "Plan.md", mimeType: "text/markdown", buffer: Buffer.from(file) }]);
  await expect(page.getByText("1 page added.")).toBeVisible();
  await nb(page).locator(".nb-list").getByRole("link", { name: "Plan" }).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
  await page.getByRole("checkbox", { name: "Learn the basic mates" }).check();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await shot(page, "nb-roadmap");
  await page.getByRole("link", { name: "All sections" }).first().click();
  await expect(nb(page).getByText("2 of 4 ticked")).toBeVisible();
  await shot(page, "nb-home");
});

test("games come in from Chess.com by username, and one can be written about", async ({ page }) => {
  await page.clock.install({ time: NOW });
  const at = (days: number) => Math.floor(NOW.getTime() / 1000) - days * 86_400;
  const game = (id: number, days: number, rating: number, won: boolean) => ({ url: `https://www.chess.com/game/live/${id}`, end_time: at(days), rated: true, rules: "chess", time_class: "rapid", eco: "https://www.chess.com/openings/Italian-Game", white: { username: "made_up", rating, result: won ? "win" : "resigned" }, black: { username: `Rival${id}`, rating: 700, result: won ? "resigned" : "win" } });
  await page.route("https://api.chess.com/**", (r) => r.fulfill(r.request().url().includes("nobody") ? { status: 404, json: {} } : { json: r.request().url().endsWith("archives") ? { archives: ["https://api.chess.com/pub/player/made_up/games/2027/02"] } : { games: [game(1, 9, 700, false), game(2, 1, 716, true)] } }));
  await go(page);
  await page.getByRole("button", { name: "Add your username" }).click();
  await dialog(page).getByLabel("Chess.com username").fill("nobody");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Chess.com has no player called nobody.")).toBeVisible();
  await page.getByRole("button", { name: "Change usernames" }).click();
  await dialog(page).getByLabel("Chess.com username").fill("made_up");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("2 new games added.")).toBeVisible();
  await expect(page.locator(".sk-hero h3")).toHaveText("716 rapid rating");
  await page.getByRole("button", { name: "Check for new games" }).click();
  await expect(page.getByText("No new games.")).toBeVisible();
  await shot(page, "chess-games");
  await page.getByRole("link", { name: "Write notes on Loss against Rival1, 1 Feb" }).click();
  await expect(nb(page).getByLabel("Title")).toHaveValue("Loss against Rival1, 1 Feb");
  await text(page).fill("Dropped the knight on move 9.");
  await shot(page, "nb-writing");
  await page.getByRole("link", { name: "Back to chess" }).click();
  await page.getByRole("link", { name: "Open notes on Loss against Rival1, 1 Feb" }).click();
  await expect(nb(page).getByText("Dropped the knight on move 9.")).toBeVisible();
  await expect(nb(page).getByRole("link", { name: /Loss against Rival1/ })).toHaveAttribute("href", "https://www.chess.com/game/live/1");
});

test("one press adds the chess roadmap, and it doesn't come twice", async ({ page }) => {
  await go(page, "&view=notes");
  await page.getByRole("button", { name: "Add the roadmap" }).click();
  await expect(page.getByText(/^\d\d pages added\.$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add the roadmap" })).toHaveCount(0);
  await shot(page, "roadmap-home");
  await page.getByRole("link", { name: "Open the roadmap" }).click();
  await expect(nb(page).getByText("0% (0 of")).toBeVisible();
  await shot(page, "roadmap-start");
  await page.getByRole("link", { name: "All sections" }).first().click();
  await nb(page).getByRole("link", { name: /^Repertoire/ }).click();
  await nb(page).getByRole("link", { name: "Opening Repertoire" }).first().click();
  await shot(page, "roadmap-repertoire");
  await nb(page).locator(".nb-table a").first().click();
  await expect(nb(page).getByRole("link", { name: "Open the position" }).first()).toHaveAttribute("href", /analysis\/standard\/.+_[wb]_.+_\d+_\d+$/);
  await shot(page, "roadmap-opening");
});

test("every skill has a notebook of its own, and Philosophy is a skill like the rest", async ({ page }) => {
  await page.goto("/#/skills");
  await page.getByRole("link", { name: "Open philosophy" }).click();
  await expect(page.getByRole("button", { name: "Start 30 min session" })).toBeVisible();
  await shot(page, "philosophy");
  await page.getByRole("link", { name: "Write a page" }).click();
  await nb(page).getByLabel("Title").fill("Socrates");
  await text(page).fill("Ask what a word means before arguing about it. See [[Italian Game]].");
  await page.getByRole("link", { name: "Back to philosophy" }).click();
  await expect(page.getByRole("region", { name: "Notebook" }).getByText("1 page", { exact: true })).toBeVisible();
  // Its pages stay out of the other notebooks, and the speaking roadmap goes into the speaking one.
  await page.goto("/#/skills?skill=speaking&view=notes");
  await expect(page.getByRole("region", { name: "Sections" }).getByText("0 pages")).toBeVisible();
  await page.getByRole("button", { name: "Add the roadmap" }).click();
  await expect(page.getByText(/^\d\d pages added\.$/)).toBeVisible();
  await expect(nb(page).locator(".nb-sections strong")).toHaveText(["Roadmap", "Stories", "Answers and talks", "Practice"]);
  await page.goto("/#/skills?skill=speaking");
  await page.getByRole("region", { name: "Notebook" }).getByRole("link", { name: "Open the roadmap" }).click();
  await expect(nb(page).getByRole("heading", { name: "The five stages" })).toBeVisible();
  await page.goto("/#/skills?skill=speaking");
  await shot(page, "speaking-notebook");
  await page.goto("/#/skills");
  await shot(page, "home-five");
});
