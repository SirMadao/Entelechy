import { expect, test, type Page } from "@playwright/test";

const dialog = (page: Page) => page.locator("dialog.athena-dialog");
const open = async (page: Page, hash = "") => { await page.goto(`/#/athena${hash}`); };

async function addBook(page: Page) {
  await open(page);
  await page.getByRole("button", { name: "Add a book" }).click();
  await dialog(page).getByLabel("Title").fill("The Salt Archive");
  await dialog(page).getByLabel("Author").fill("Nora Vale");
  await dialog(page).getByLabel("How many chapters").fill("24");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await open(page, "?view=library");
  await page.locator(".athena").getByRole("link", { name: /The Salt Archive/ }).first().click();
  await expect(page).toHaveURL(/book=/);
  return /book=([^&]+)/.exec(page.url())![1]!;
}

test("a chapter note saves itself, survives a reload and joins its book", async ({ page }) => {
  const book = await addBook(page);
  await open(page, `?note=new&type=note&book=${book}&chapter=3`);
  await page.getByLabel("Title").fill("Low tide");
  const note = page.getByRole("textbox", { name: "Note", exact: true });
  await note.fill("The harbour empties before the bell.");
  await expect(page.getByText("Saved", { exact: false }).first()).toBeVisible();
  await expect(page).not.toHaveURL(/note=new/);
  await page.reload();
  await expect(note).toHaveValue("The harbour empties before the bell.");
  await open(page, `?book=${book}`);
  await expect(page.getByRole("link", { name: /Low tide/ })).toBeVisible();
});

test("a character and an article without a book both have a place", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Character" }).click();
  await dialog(page).getByLabel("Character's name").fill("Mira");
  await dialog(page).getByRole("textbox").last().fill("Trusts nobody but her brother.");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Link" }).click();
  await dialog(page).getByLabel("Link or title").fill("example.substack.com/p/the-waiting-mind");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await open(page, "?view=notes");
  await expect(page.locator(".athena").getByText("Mira", { exact: true }).first()).toBeVisible();
  await open(page, "?view=library");
  await expect(page.locator(".athena").getByText("The waiting mind").first()).toBeVisible();
});

test("a saved quote shows on Cockpit and leads back to Athena", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Quote" }).click();
  await dialog(page).getByLabel("The quote").fill("Attention begins in the pause.");
  await dialog(page).getByLabel("Who said it").fill("Eli Park");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.goto("/#/cockpit");
  await expect(page.locator(".transmission")).toContainText("Attention begins in the pause.");
  await page.locator(".transmission").getByRole("link", { name: /Eli Park/ }).click();
  await expect(page).toHaveURL(/athena\?quote=/);
  await expect(page.locator(".quote-list")).toContainText("Attention begins in the pause.");
});

test("finishing a reading session moves your place in the book", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const book = await addBook(page);
  await page.getByRole("button", { name: /(Start|Continue) reading/ }).click();
  await expect(page.locator(".athena")).toContainText("Reading now");
  await page.getByRole("button", { name: /Finish/ }).click();
  const chapter = page.getByLabel("Chapter reached");
  await expect(chapter).toBeVisible();
  // The first session ever also unlocks an achievement, which covers the page for a moment.
  await expect(async () => {
    await page.keyboard.press("Escape");
    await chapter.fill("5");
    await page.getByRole("button", { name: "Save my place" }).click({ timeout: 1000 });
  }).toPass();
  await open(page, `?book=${book}`);
  await expect(page.locator(".athena")).toContainText("Chapter 5 of 24");
});

test("quick taps on the chapter stepper all count", async ({ page }) => {
  const book = await addBook(page);
  // Two taps, one event apart: too close together for the first to have been saved.
  await page.getByRole("button", { name: "On a chapter" }).evaluate(async (b: HTMLElement) => { b.click(); await new Promise((next) => setTimeout(next)); b.click(); });
  await expect(page.locator(".book-place")).toHaveText("Chapter 2 of 24");
  await page.getByRole("button", { name: "Back a chapter" }).click();
  await expect(page.locator(".book-place")).toHaveText("Chapter 1 of 24");
  await page.waitForTimeout(500);
  await open(page, `?book=${book}`);
  await page.reload();
  await expect(page.locator(".book-place")).toHaveText("Chapter 1 of 24");
});

test("an article title that is too long is explained, not refused in code", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Link" }).click();
  await dialog(page).getByLabel("Link or title").fill("a long title ".repeat(20));
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toContainText("too long for a title");
});
