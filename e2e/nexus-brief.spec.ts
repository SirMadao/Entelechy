import { test,expect } from "@playwright/test";

test("Sunday review shows its source and reuses the answer",async({page})=>{
  await page.clock.setFixedTime(new Date("2026-12-20T10:00:00Z"));
  let calls=0;
  await page.route("**/api/nexus/summary",r=>{
    calls++;
    return r.fulfill({json:{text:"A quiet Sunday, sir.",source:{provider:"Anthropic",model:"Claude Sonnet 5.5"},costPence:0.1,spentPence:4,capPence:200}});
  });
  await page.goto("/#/cockpit");
  const card=page.getByRole("region",{name:"Weekly review"});
  await expect(card).toContainText("A quiet Sunday");
  await expect(card).toContainText("Sent to Anthropic · Claude Sonnet 5.5 · 0.1p · £0.04 of £2 this month");
  await page.goto("/#/academy");
  await expect(card).toHaveCount(0);
  await page.goto("/#/cockpit");
  await expect(card).toBeVisible();
  await expect(card).toContainText("A quiet Sunday");
  expect(calls).toBe(1);
});

test("Morning suggestion opens a proposal only once",async({page})=>{
  for(const day of [14,15,16]){
    await page.clock.setFixedTime(new Date("2026-12-"+day+"T09:00:00Z"));
    await page.goto("/#/athlete");
    await page.getByRole("button",{name:"Mark done"}).first().click();
    await expect(page.getByText(/Done today/).first()).toBeVisible();
    await page.goto("/#/device");
    await expect(page.getByRole("heading",{level:1})).toContainText(/Device/i);
  }
  await page.clock.setFixedTime(new Date("2026-12-17T09:00:00Z"));
  await page.goto("/#/cockpit");
  await page.getByText("Review with Nexus").click();
  await expect(page.getByRole("dialog",{name:"Nexus"}).getByText("Confirm",{exact:true})).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByRole("heading",{name:"Learning day"})).toBeVisible();
  await expect(page.getByText("Review with Nexus")).toHaveCount(0);
});
