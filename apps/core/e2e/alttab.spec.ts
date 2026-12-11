import { expect, test } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

// Alt+Tab wraps its cells into rows when they do not fit in one, as Windows' switcher does: every cell is in view and
// nothing scrolls sideways.

const APPS = ["Notepad", "Calculator", "Clock", "Calendar", "Diff", "Paint"];

// Six windows overlap, so a pointer cannot reach every Close: the click goes to each button itself.
test.afterEach(async ({ page }) => {
  await page.keyboard.up("Alt");
  const closes = page.locator("[data-window-id] button[title='Close']");
  for (let left = await closes.count(); left > 0; left--) {
    await closes.first().dispatchEvent("click");
    await expect(closes).toHaveCount(left - 1);
  }
});

test("six windows wrap into rows and every cell is in view", async ({ page }, info) => {
  test.skip(!["phone-390", "desktop-1280"].includes(info.project.name), "a phone and a desktop are enough");
  test.setTimeout(120_000);
  await openDesktop(page);
  for (const app of APPS) await openFromStart(page, app);

  await page.keyboard.down("Alt");
  await page.keyboard.press("Tab");
  const box = page.getByTestId("alt-tab-switcher").locator("> div");
  await expect(box).toBeVisible();

  const m = await box.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const cells = [...el.children].map((c) => c.getBoundingClientRect());
    return {
      scrollWidth: el.scrollWidth,
      width: el.clientWidth,
      cells: cells.length,
      inView: cells.filter((r) => r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom)
        .length,
      rows: new Set(cells.map((r) => Math.round(r.top))).size,
    };
  });
  expect(m.scrollWidth, "no sideways scroll").toBeLessThanOrEqual(m.width);
  expect(m.inView, "every cell in view").toBe(APPS.length);
  expect(m.rows, "rows").toBe(info.project.name === "phone-390" ? 3 : 1);
});
