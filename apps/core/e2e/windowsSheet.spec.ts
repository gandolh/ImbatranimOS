import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import { closeWindows, openDesktop, openFromStart } from "./desktop";

type Screen = { width: number; height: number; touch: boolean };

test.beforeEach(() => {
  test.skip(test.info().project.name !== "phone-390", "each test sets its own screens, so one project runs them");
});

async function desktopAt(browser: Browser, info: TestInfo, screen: Screen): Promise<Page> {
  const context = await browser.newContext({
    ...info.project.use,
    viewport: { width: screen.width, height: screen.height },
    isMobile: screen.touch,
    hasTouch: screen.touch,
    deviceScaleFactor: screen.touch ? 2 : 1,
  });
  const page = await context.newPage();
  await openDesktop(page);
  await closeWindows(page);
  return page;
}

test("on a phone the windows button replaces the task strip and its sheet switches and closes windows", async ({
  browser,
}, info) => {
  const page = await desktopAt(browser, info, { width: 390, height: 844, touch: true });
  const taskbar = page.getByTestId("taskbar");
  await expect(taskbar.getByRole("button", { name: "Windows, 0 open" })).toBeVisible();

  await openFromStart(page, "Calculator");
  await openFromStart(page, "Clock");
  await openFromStart(page, "Calendar");
  await expect(taskbar.locator("[data-task-strip]")).toHaveCount(0);
  const button = taskbar.getByRole("button", { name: "Windows, 3 open" });
  await expect(button).toBeVisible();
  await expect(button).toHaveText("3");

  await button.tap();
  const sheet = page.getByRole("dialog", { name: "Windows" });
  await expect(sheet).toBeVisible();
  const rows = sheet.locator("[data-window-row]");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("Calendar");
  await expect(rows.last()).toContainText("Calculator");

  await rows.last().getByRole("button").first().tap();
  await expect(sheet).toBeHidden();
  const calculator = page.locator("[data-window-id]").filter({ hasText: "Calculator" }).last();
  const z = async (w: typeof calculator) => Number(await w.evaluate((el) => getComputedStyle(el).zIndex));
  for (const other of ["Clock", "Calendar"]) {
    const win = page.locator("[data-window-id]").filter({ hasText: other }).last();
    expect(await z(calculator)).toBeGreaterThan(await z(win));
  }

  await button.tap();
  await expect(sheet).toBeVisible();
  await expect(rows.first()).toContainText("Calculator");
  await sheet.getByRole("button", { name: /^Close Clock/ }).tap();
  await expect(rows).toHaveCount(2);
  await sheet.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(sheet).toBeHidden();
  await expect(taskbar.getByRole("button", { name: "Windows, 2 open" })).toHaveText("2");
  await page.context().close();
});

test("closeWindows closes windows that cover each other on a phone", async ({ browser }, info) => {
  const page = await desktopAt(browser, info, { width: 390, height: 844, touch: true });
  await openFromStart(page, "Calculator");
  await openFromStart(page, "Clock");
  await openFromStart(page, "Calendar");

  await closeWindows(page);

  await expect(page.getByTestId("taskbar").getByRole("button", { name: "Windows, 0 open" })).toBeVisible();
  await page.context().close();
});

for (const screen of [
  { width: 768, height: 1024, touch: true },
  { width: 390, height: 844, touch: false },
]) {
  const where = `${screen.width}x${screen.height} with ${screen.touch ? "touch only" : "a mouse"}`;
  test(`the taskbar at ${where} keeps its task strip and has no windows button`, async ({ browser }, info) => {
    const page = await desktopAt(browser, info, screen);
    await openFromStart(page, "Calculator");
    const taskbar = page.getByTestId("taskbar");
    await expect(taskbar.locator("[data-task-strip]")).toBeVisible();
    await expect(taskbar.locator("[data-task-id]")).toHaveCount(1);
    await expect(taskbar.getByRole("button", { name: /^Windows, / })).toHaveCount(0);
    await page.context().close();
  });
}
