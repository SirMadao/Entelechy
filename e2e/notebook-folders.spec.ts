import { expect, test } from "@playwright/test";

test("folders expand independently and a single page can be removed after confirmation", async ({ page, isMobile }) => {
  await page.goto("/#/skills?skill=chess&view=notes");
  await page.getByLabel("Pages to add").setInputFiles(["Italian", "English"].map(title => ({
    name: title + ".md", mimeType: "text/markdown", buffer: Buffer.from("---\nsection: Openings\n---\n# " + title),
  })));
  await expect(page.getByText("2 pages added.")).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "Browse folders" }).click();
  const tree = page.getByRole("navigation", { name: "Notebook" });
  await tree.getByRole("button", { name: "Expand Openings" }).click();
  await tree.getByRole("button", { name: "Expand Endgames" }).click();
  await expect(tree.getByText("No pages yet")).toBeVisible();
  const remove = tree.getByRole("button", { name: "Delete “Italian”" });
  page.once("dialog", d => void d.dismiss());
  await remove.click();
  await expect(tree.getByText("Italian")).toBeVisible();
  page.once("dialog", d => void d.accept());
  await remove.click();
  await expect(tree.getByText("Italian")).toHaveCount(0);
  await expect(tree.getByText("English")).toBeVisible();
  await page.reload();
  await expect(page.locator(".nb-main").getByText("English", { exact: true })).toBeVisible();
  await expect(page.locator(".nb-main").getByText("Italian", { exact: true })).toHaveCount(0);
});
