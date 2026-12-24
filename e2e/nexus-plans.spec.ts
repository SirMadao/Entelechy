import { expect, test } from "@playwright/test";
import { say, setup } from "./nexusVoice";

test("Nexus moves and cancels plans on the open Chronos screen, and looks after to-dos", async ({ page }) => {
  const lines = await setup(page);
  const day = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const heard = (line: string | RegExp) => expect.poll(() => lines.at(-1)).toMatch(line);
  await page.goto(`/#/chronos?day=${day}`);
  await say(page, "Hey Nexus plan maths tomorrow from 4pm to 5pm");
  await heard(/confirm/);
  await expect(page.locator("dialog.nx[open]")).toHaveAttribute("data-phase", "Listening");
  await say(page, "yes");
  await heard("Saved, sir.");
  await expect(page.locator("dialog.nx[open]")).toHaveAttribute("data-phase", "Listening");
  await say(page, "close Nexus");
  await expect(page.locator("dialog.nx[open]")).toHaveCount(0);
  const block = page.getByRole("button", { name: /Maths.*16:00/ }).first();
  await expect(block).toBeVisible();
  await say(page, "Hey Nexus move my maths to 6pm");
  await heard(/Maths tomorrow at 6, sir/);
  await expect(page.getByRole("button", { name: /Maths.*18:00/ }).first()).toBeVisible();
  await say(page, "Hey Nexus cancel my maths");
  await heard(/Maths tomorrow at 6 is off your plan, sir/);
  await expect(page.getByRole("button", { name: /Maths.*18:00/ })).toHaveCount(0);
  await say(page, "Hey Nexus undo that");
  await expect(page.getByRole("button", { name: /Maths.*18:00/ }).first()).toBeVisible();
  await say(page, "Hey Nexus what level am I");
  await heard(/^Level 1, sir/);
});
