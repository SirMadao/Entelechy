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
