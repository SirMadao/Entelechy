import { expect, test } from "@playwright/test";
import { say, setup } from "./nexusVoice";

test("a loosely worded ask still opens the screen, through the AI", async ({ page }) => {
  const lines = await setup(page);
  const done = { reply: "", tools: [{ name: "open_screen", input: { do: "open", name: "Revision sheet" } }], source: { provider: "Anthropic", model: "m" }, costPence: 1, spentPence: 1, capPence: 200 };
  await page.route("**/api/nexus/command", (r) => r.fulfill({ contentType: "application/x-ndjson", body: `${JSON.stringify({ done })}\n` }));
  await page.goto("/#/cockpit");
  await say(page, "Hey Nexus I fancy a look at that thing with all my topics in");
  await expect(page.getByRole("heading", { name: "Revision Sheet" })).toBeVisible();
  await expect.poll(() => lines.at(-1)).toBe("Revision sheet, sir.");
  await expect(page.locator("dialog.nx[open]")).toHaveCount(0);
});

test("Nexus keeps quiet when the helper brings Vivaldi forward, and explains when it doesn't", async ({ page }) => {
  await page.addInitScript(() => { document.hasFocus = () => !(window as unknown as { vivaldi?: boolean }).vivaldi; });
  const lines = await setup(page);
  await page.goto("/#/cockpit");
  await say(page, "Hey Nexus open my reading workspace");
  await expect.poll(() => lines.at(-1), { timeout: 9000 }).toMatch(/Vivaldi/);
  await expect(page.locator("[aria-label=Nexus].nx-small")).toHaveCount(0);
  const before = lines.length;
  await say(page, "Hey Nexus open my reading workspace");
  await page.evaluate(() => { (window as unknown as { vivaldi?: boolean }).vivaldi = true; });
  await expect(page.locator("[aria-label=Nexus].nx-small")).toHaveCount(0);
  expect(lines.slice(before).filter((l) => /Vivaldi|helper/.test(l))).toEqual([]);
});
