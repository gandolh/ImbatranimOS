import { expect, test, type Page } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

// Files on a phone: the crumb row keeps every name whole and shows the current folder, the crumbs and the search field
// reach the 44 px touch floor, and the Places sheet scrolls the open folder into view.

const BASE = "zz-e2e-files-phone";
const DEEP = [BASE, "Quarterly reports for the whole of 2026", "Archive"];
const FILLERS = Array.from({ length: 14 }, (_, i) => `aa-e2e-files-phone-filler-${String(i).padStart(2, "0")}`);

test.skip(({ isMobile }) => !isMobile, "a phone check");

async function make(page: Page, path: string): Promise<void> {
  const res = await page.request.post("/api/files/directory", { data: { root: "home", path } });
  expect(res.ok(), `created ${path}`).toBe(true);
}

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  for (let i = 1; i <= DEEP.length; i++) await make(page, DEEP.slice(0, i).join("/"));
  for (const f of FILLERS) await make(page, f);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  for (const p of [BASE, ...FILLERS]) {
    await page.request.delete(`/api/files?root=home&path=${encodeURIComponent(p)}`);
  }
  await context.close();
});

async function goDeep(page: Page) {
  await openDesktop(page);
  const win = await openFromStart(page, "File Manager");
  for (const name of DEEP) {
    await win.getByRole("button", { name: "Places" }).click();
    await page.getByRole("dialog", { name: "Places" }).getByRole("button", { name, exact: true }).click();
  }
  return win;
}

test("every crumb is whole and the current folder shows", async ({ page }) => {
  const win = await goDeep(page);
  const crumbs = win.locator("button", { hasText: /^(Home|zz-e2e-files-phone|Quarterly.*|Archive)$/ });
  await expect(crumbs).toHaveCount(4);
  for (const crumb of await crumbs.all()) {
    const cut = await crumb.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cut, `${await crumb.textContent()} is not cut`).toBe(false);
  }
  const last = crumbs.last();
  const row = last.locator("xpath=ancestor::div[contains(@class,'overflow-x-auto')][1]");
  const [l, r] = await Promise.all([last.boundingBox(), row.boundingBox()]);
  expect(l!.x).toBeGreaterThanOrEqual(r!.x - 0.5);
  expect(l!.x + l!.width).toBeLessThanOrEqual(r!.x + r!.width + 0.5);
});

test("the crumbs and the search field reach 44 px", async ({ page }) => {
  const win = await goDeep(page);
  for (const crumb of await win.locator("button", { hasText: /^(Home|zz-e2e-files-phone|Archive)$/ }).all()) {
    const box = (await crumb.boundingBox())!;
    expect(box.height, `${await crumb.textContent()}`).toBeGreaterThanOrEqual(44);
  }
  const field = (await win.getByRole("searchbox", { name: "Search this folder" }).boundingBox())!;
  expect(field.height).toBeGreaterThanOrEqual(44);
});

test("the Places sheet shows the open folder", async ({ page }) => {
  const win = await goDeep(page);
  await win.getByRole("button", { name: "Places" }).click();
  const sheet = page.getByRole("dialog", { name: "Places" });
  const row = sheet.getByRole("button", { name: DEEP[2], exact: true });
  await expect(row).toBeVisible();
  const scroller = row.locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')][1]");
  await expect
    .poll(async () => {
      const [r, s] = await Promise.all([row.boundingBox(), scroller.boundingBox()]);
      return r!.y >= s!.y - 0.5 && r!.y + r!.height <= s!.y + s!.height + 0.5;
    })
    .toBe(true);
});
