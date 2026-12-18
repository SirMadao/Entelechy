import { test,expect } from "@playwright/test";

for (const pdf of [false,true]) test("Check a draft from "+(pdf?"a PDF":"pasted text"),async({page})=>{
  await page.route("**/api/nexus/mapping",async r=>{
    const paper=r.request().postDataJSON();
    expect(pdf?paper.pdfBase64:paper.paperText).toBeTruthy();
    await r.fulfill({json:{mapping:{parts:[{label:"1a",marks:4,topics:["B2"]},{label:"2",marks:2,topics:["unknown"]}]}}});
  });
  await page.goto("/#/academy");
  await page.getByRole("button",{name:/Past papers/}).click();
  await page.getByText("Draft mapping",{exact:true}).click();
  if(pdf) await page.getByLabel("Or choose a PDF").setInputFiles({name:"paper.pdf",mimeType:"application/pdf",buffer:Buffer.from("%PDF-1.4")});
  else await page.getByLabel("Paper text").fill("1a Surds [4]");
  await page.getByText("Send to Nexus").click();
  await expect(page.getByText("Check every row before saving.")).toBeVisible();
  await expect(page.getByText(/2: no topic/)).toBeVisible();
  await expect(page.getByLabel("Marks for 1(a)")).toHaveValue("4");
  await expect(page.getByLabel("Topic for 1(a)")).toHaveValue(/Surds/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
