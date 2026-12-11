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

for (const screen of [
  { width: 768, height: 1024, touch: true },
  { width: 1024, height: 768, touch: true },
  { width: 768, height: 1024, touch: false },
  { width: 1280, height: 800, touch: false },
]) {
  const where = `${screen.width}x${screen.height} with ${screen.touch ? "touch only" : "a mouse"}`;

  test(`the taskbar at ${where} has ${screen.touch ? "one workspace button" : "four pips"}`, async ({
    browser,
  }, info) => {
    const page = await desktopAt(browser, info, screen);
    const taskbar = page.getByTestId("taskbar");
    const button = taskbar.getByRole("button", { name: /^Workspace \d of \d/ });
    const pips = taskbar.getByRole("group", { name: "Workspaces" });
    await expect(button).toBeVisible({ visible: screen.touch });
    await expect(pips).toBeVisible({ visible: !screen.touch });
    if (screen.touch) {
      await button.tap();
      await expect(page.getByRole("menu", { name: "Workspaces" })).toBeVisible();
    }
    await page.context().close();
  });

  test(`a new window at ${where} opens ${screen.touch ? "maximised" : "at its own size"}`, async ({
    browser,
  }, info) => {
    const page = await desktopAt(browser, info, screen);
    const win = await openFromStart(page, "Calendar");
    const taskbar = (await page.getByTestId("taskbar").boundingBox())!;
    const fills = async () => {
      const box = (await win.boundingBox())!;
      return box.x === 0 && box.y === 0 && box.width === screen.width && Math.round(box.height) === taskbar.y;
    };
    await page.waitForTimeout(500);
    expect(await fills()).toBe(screen.touch);
    if (screen.touch) {
      await win.locator("button[title='Restore']").tap();
      await expect.poll(fills).toBe(false);
      const box = (await win.boundingBox())!;
      expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.width, JSON.stringify(box)).toBe(true);
    }
    await win.locator("button[title='Close']").click();
    await page.context().close();
  });
}
