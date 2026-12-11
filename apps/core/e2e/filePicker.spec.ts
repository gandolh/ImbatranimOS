import { expect, test } from "@playwright/test";
import { openDesktop } from "./desktop";

// On a touch-only screen the file dialog's box grows to up to 60% of the viewport (never under 340 px); with a mouse it
// stays 340 px.

const touchTablet = { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true };

async function pickerHeight(page: import("@playwright/test").Page): Promise<number> {
  await openDesktop(page);
  await page.evaluate(async () => {
    const path = "/src/system/filePortal.tsx";
    const m = (await import(/* @vite-ignore */ path)) as { requestPick: (o: object) => Promise<unknown> };
    void m.requestPick({ mode: "open", title: "Open" });
  });
  const picker = page.locator("[data-file-picker]");
  await expect(picker).toBeVisible();
  return picker.evaluate((el) => el.getBoundingClientRect().height);
}

test.describe("a touch tablet", () => {
  test.use(touchTablet);
  test("the box takes 60% of the viewport", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop-1280", "one run; the project's own size is replaced");
    const h = await pickerHeight(page);
    expect(h).toBeGreaterThan(340);
    expect(h).toBeLessThanOrEqual(1024 * 0.6 + 1);
  });
});

test("a mouse keeps 340 px", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1280", "the desktop is the mouse case");
  expect(await pickerHeight(page)).toBe(340);
});
