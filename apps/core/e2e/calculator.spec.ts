import { expect, test, type Locator } from "@playwright/test";
import { closeWindows, openDesktop, openFromStart } from "./desktop";

// Calculator opens maximised on a phone. Its keys take the height under the display there, in every mode with a
// keypad; on a desktop the window keeps its default layout.

async function keys(win: Locator, mode: string) {
  await win.getByRole("tab", { name: mode }).click();
  const panel = win.locator("[role=tabpanel]:not([hidden])");
  return panel.evaluate((el) => {
    const shown = [...el.querySelectorAll("button")].filter((b) => b.offsetParent !== null);
    const digits = shown.filter((b) => /^[0-9]$/.test(b.textContent?.trim() ?? ""));
    const foot = el.getBoundingClientRect().bottom;
    return {
      digitHeight: Math.min(...digits.map((b) => b.getBoundingClientRect().height)),
      gapToFoot: foot - Math.max(...shown.map((b) => b.getBoundingClientRect().bottom)),
    };
  });
}

test.afterEach(async ({ page }) => closeWindows(page));

test("on a phone the keys share the height under the display", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("phone"), "phones only");
  await openDesktop(page);
  const win = await openFromStart(page, "Calculator");

  const basic = await keys(win, "Basic");
  expect(basic.digitHeight, "a basic key").toBeGreaterThan(44);
  expect(basic.gapToFoot, "the keypad reaches the window's foot").toBeLessThanOrEqual(10);
  for (const mode of ["Sci", "Prog"]) {
    const pad = await keys(win, mode);
    expect(pad.digitHeight, `a ${mode} key`).toBeGreaterThan(44);
    expect(pad.gapToFoot, `the ${mode} keypad reaches the window's foot`).toBeLessThanOrEqual(10);
  }
});

test("on a desktop the window keeps its layout", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1280", "desktop checks run at 1280");
  await openDesktop(page);
  const win = await openFromStart(page, "Calculator");
  for (const mode of ["Basic", "Sci", "Prog"]) {
    expect((await keys(win, mode)).digitHeight, `a ${mode} key`).toBeLessThanOrEqual(32);
  }
});
