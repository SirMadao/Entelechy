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
  await expect(page.locator(".chapters").getByRole("link", { name: /Low tide/ })).toBeVisible();
  // Its square in the chapter grid opens the note, and an empty one starts a new note.
  await expect(page.getByRole("link", { name: "Chapter 4: write a note" })).toBeVisible();
  await page.getByRole("link", { name: "Chapter 3: Low tide" }).click();
  await expect(note).toHaveValue("The harbour empties before the bell.");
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
  await expect(page.locator(".on-stage")).toContainText("Attention begins in the pause.");
  // Quotes stay out of the notes.
  await open(page, "?note=new&type=note");
  await page.getByLabel("Title").fill("Plain page");
  await expect(page.getByText("✓ Saved")).toBeVisible();
  await expect(page.locator(".athena")).not.toContainText("Attention begins");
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

test("the writing desk lists notes, and ⋯ files or deletes one", async ({ page, isMobile }) => {
  await addBook(page);
  await open(page, "?note=new&type=note");
  await page.getByLabel("Title").fill("Loose thought");
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Finishing is not the point.");
  await expect(page.getByText("✓ Saved")).toBeVisible();
  await page.getByRole("button", { name: "Note options" }).click();
  await page.getByLabel("Which book or article is it about?").selectOption({ label: "The Salt Archive" });
  await page.keyboard.press("Escape");
  await expect(page.locator(".more-menu")).toHaveCount(0);
  await open(page, "?view=notes");
  const list = page.getByRole("complementary", { name: "Your notes" });
  await expect(list.getByRole("heading", { name: "The Salt Archive" })).toBeVisible();
  // A phone shows the list or the page, never both.
  await expect(page.locator(".note")).toBeVisible({ visible: !isMobile });
  await list.getByRole("link", { name: /Loose thought/ }).click();
  await expect(page.getByRole("textbox", { name: "Note", exact: true })).toHaveValue("Finishing is not the point.");
  await expect(list).toBeVisible({ visible: !isMobile });

  await page.getByRole("button", { name: "Write full screen" }).click();
  await expect(page.locator(".lib-bar")).toBeHidden();
  const wide = (await page.locator(".note").boundingBox())!.width;
  expect(wide).toBeGreaterThan(page.viewportSize()!.width * 0.8);
  await page.keyboard.press("Escape");
  await expect(page.locator(".lib-bar")).toBeVisible();

  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Note options" }).click();
  await page.getByRole("button", { name: "Delete this note" }).click();
  await expect(page).toHaveURL(/book=/);
  await open(page, "?view=notes");
  await expect(page.getByText("Nothing written yet")).toBeVisible();
});

test("quick add makes the book a quote is from, and the card moves it between sections", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Quote" }).click();
  await dialog(page).getByLabel("The quote").fill("Winter is only the sea thinking.");
  await dialog(page).getByLabel("Which book or article is it from?").selectOption("new");
  await dialog(page).getByLabel("Its title, or a link to it").fill("Low Winter Sun");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await open(page, "?view=quotes");
  const quote = page.locator(".on-stage");
  await expect(quote.getByRole("link", { name: "Low Winter Sun" })).toBeVisible();
  await quote.getByLabel("Section").selectOption({ label: "🌊 Calm" });
  await quote.getByRole("button", { name: "Favourite" }).click();
  await expect(quote.getByRole("button", { name: "Favourite" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(quote.getByLabel("Section").locator("option:checked")).toHaveText("🌊 Calm");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the star map rests once it has opened, and only something new flies in", async ({ page, isMobile }) => {
  await addBook(page);
  await open(page);
  const map = page.locator(".star-map");
  await expect(map.locator(".map-book")).toHaveCount(1);
  await page.reload();
  await expect(map.locator(".map-book")).toHaveCount(1);
  await expect(map.locator("[data-new]")).toHaveCount(0);
  await page.getByRole("button", { name: /^\+ Add/ }).click();
  await dialog(page).getByRole("button", { name: "Quote" }).click();
  await dialog(page).getByLabel("The quote").fill("The bell rings for nobody.");
  await dialog(page).getByRole("button", { name: /^Save/ }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(map.locator(".map-dot[data-new]")).toHaveCount(1);
  await expect(map.locator(".map-book[data-new]")).toHaveCount(0);
  // Nothing is left moving on a still screen (D-071).
  await page.mouse.move(0, 0);
  await expect.poll(() => map.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length), { timeout: 12_000 }).toBe(0);
  if (!isMobile) {
    await map.locator(".map-book .core").hover();
    await expect(map.locator("figcaption")).toContainText("The Salt Archive");
  }
});

test("the owl replays one sweep and respects reduced motion", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("entelechy.motion", "system"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  const owl = page.getByRole("button", { name: "Replay star map animation" });
  await owl.focus();
  await owl.press("Enter");
  await expect(owl).toBeFocused();
  const sweep = page.locator(".map-sweep");
  await expect(sweep).toHaveCSS("animation-name", "map-scan");
  await expect(sweep).toHaveCSS("animation-iteration-count", "1");
  await expect.poll(() => sweep.evaluate(el => el.getAnimations().every(a => a.playState === "finished"))).toBe(true);
  await expect(sweep).toHaveCSS("opacity", "0");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(owl).toBeHidden();
  await expect(sweep).toHaveCSS("animation-name", "none");
});

test("the star map clears pending pointer movement on exit", async ({ page }) => {
  await open(page);
  const sky = page.locator(".map-sky");
  const tilt = () => sky.locator(".map-heart").evaluate(el => (el as SVGElement).style.transform);
  await sky.dispatchEvent("pointermove", { pointerType: "mouse", clientX: 50, clientY: 100 });
  await expect.poll(tilt).toContain("translate(");
  await sky.evaluate(el => {
    el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
    el.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }));
    return new Promise(requestAnimationFrame);
  });
  expect(await tilt()).toBe("");
  await sky.dispatchEvent("pointermove", { pointerType: "touch" });
  await sky.evaluate(() => new Promise(requestAnimationFrame));
  expect(await tilt()).toBe("");
});
