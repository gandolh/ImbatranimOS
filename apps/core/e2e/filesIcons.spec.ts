import { expect, test, type Locator, type Page } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

// Files in icons view never scrolls sideways, at window widths just over a multiple of the 96 px tile.

const BASE = "zz-e2e-files-icons";
const ITEMS = Array.from({ length: 40 }, (_, i) => `${BASE}/item-${String(i).padStart(2, "0")}`);

test.skip(({ isMobile }) => isMobile, "a desktop check");

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  for (const path of [BASE, ...ITEMS]) {
    const res = await page.request.post("/api/files/directory", { data: { root: "home", path } });
    expect(res.ok(), `created ${path}`).toBe(true);
  }
  await context.close();
});

test.afterAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  await page.request.delete(`/api/files?root=home&path=${encodeURIComponent(BASE)}`);
  await context.close();
});

async function contentWidth(scroller: Locator): Promise<number> {
  return scroller.evaluate((el) => el.clientWidth);
}

async function dragEastEdge(page: Page, win: Locator, dx: number): Promise<void> {
  const edge = win.locator(".cursor-e-resize");
  const box = (await edge.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 4 });
  await page.mouse.up();
}

test("the icons view fits its window at widths just over a multiple of 96 px", async ({ page }) => {
  await openDesktop(page);
  const win = await openFromStart(page, "File Manager");
  await win.getByRole("button", { name: "Switch to icons view" }).click();
  await expect(win.getByRole("button", { name: "Switch to details view" })).toBeVisible();
  await win.getByRole("button", { name: "Home", exact: true }).first().click();
  await win.locator(`[data-entry-path="${BASE}"]`).dblclick();
  await expect(win.locator(`[data-entry-path="${ITEMS[0]}"]`)).toBeVisible();
  const scroller = win
    .locator("[data-fm-listing]")
    .locator("xpath=ancestor::div[@data-slot='viewport' or contains(@class,'peer')][1]");

  for (const extra of [1, 2, 4, 6, 8]) {
    const want = 96 * 6 + extra;
    await dragEastEdge(page, win, 60);
    await dragEastEdge(page, win, want - (await contentWidth(scroller)));
    await expect.poll(() => contentWidth(scroller)).toBe(want);
    await expect(win.locator(`[data-entry-path="${ITEMS[0]}"]`)).toBeVisible();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth), {
        message: `sideways overflow at ${want}px`,
      })
      .toBeLessThanOrEqual(0);
  }
});
