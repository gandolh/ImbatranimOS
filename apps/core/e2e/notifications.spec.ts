import { expect, test, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";

const STORE_KEY = "imbatranimos:notifications";
const SEED = [
  { title: "Backup finished", body: "Copied 1,204 files from Documents to the backup folder in 3 minutes." },
  {
    title: "A very long notification title that runs past the width of a phone screen",
    body: "Its body is long as well, so it wraps onto several lines in the panel and in the toast.",
  },
  { title: "Disk almost full", body: "/home has 412 MB left." },
  { title: "Download failed", body: "archive.tar.gz could not be saved." },
];
const HISTORY = JSON.stringify({
  state: {
    notifications: SEED.map((n, i) => ({
      ...n,
      id: `e2e-${i}`,
      level: "info",
      appId: "settings",
      timestamp: Date.now() - i * 60_000,
      read: false,
    })),
    dnd: false,
  },
  version: 0,
});

type Screen = { width: number; height: number; touch: boolean };
const SCREENS: Screen[] = [
  { width: 390, height: 844, touch: true },
  { width: 360, height: 640, touch: true },
  { width: 768, height: 1024, touch: true },
  { width: 1024, height: 768, touch: true },
  { width: 1280, height: 800, touch: false },
];
const TARGET = 44;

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
  await context.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem("e2e-seeded")) return;
      localStorage.setItem(key, value);
      sessionStorage.setItem("e2e-seeded", "1");
    },
    [STORE_KEY, HISTORY] as const,
  );
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("taskbar")).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return page;
}

function bell(page: Page): Locator {
  return page.getByTestId("taskbar").getByRole("button", { name: /^Notifications/ });
}

async function press(locator: Locator, screen: Screen) {
  if (screen.touch) await locator.tap();
  else await locator.click();
}

async function openPanel(page: Page, screen: Screen): Promise<Locator> {
  await press(bell(page), screen);
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(500);
  return panel;
}

async function placement(page: Page, panel: Locator) {
  const box = await panel.boundingBox();
  const view = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  return { view, box };
}

function onScreen(box: { x: number; y: number; width: number; height: number } | null, screen: Screen) {
  if (!box) return false;
  return box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.width && box.y + box.height <= screen.height;
}

async function sizes(controls: Locator[]) {
  const out: Record<string, [number, number]> = {};
  for (const control of controls) {
    const name = (await control.getAttribute("aria-label")) ?? (await control.getAttribute("title")) ?? "";
    const box = await control.boundingBox();
    out[name || (await control.innerText())] = [Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)];
  }
  return out;
}

for (const screen of SCREENS) {
  test(`the panel opens whole on a ${screen.width}x${screen.height} screen, the first time and the second`, async ({
    browser,
  }, info) => {
    const page = await desktopAt(browser, info, screen);
    for (const open of ["first", "second"]) {
      const panel = await openPanel(page, screen);
      const seen = await placement(page, panel);
      expect(seen.view.width, `the page's width after the ${open} open`).toBe(screen.width);
      expect(onScreen(seen.box, screen), `the ${open} open at ${JSON.stringify(seen.box)}`).toBe(true);
      if (screen.width < 600) {
        const taskbar = await page.getByTestId("taskbar").boundingBox();
        expect(seen.box?.width, "a phone's sheet takes the screen's width").toBe(screen.width);
        expect(Math.round((seen.box?.y ?? 0) + (seen.box?.height ?? 0)), "the sheet ends at the taskbar").toBe(
          Math.round(taskbar?.y ?? -1),
        );
      } else {
        expect(seen.box?.width ?? 0, "the popover leaves 8 px each side").toBeLessThanOrEqual(screen.width - 16);
      }
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    await page.context().close();
  });
}

test("a box placed past the screen's edge does not widen a phone's page", async ({ browser }, info) => {
  const screen = SCREENS[0];
  const page = await desktopAt(browser, info, screen);
  const width = await page.evaluate(async () => {
    const box = document.createElement("div");
    Object.assign(box.style, {
      position: "absolute",
      left: `${innerWidth - 80}px`,
      top: `${innerHeight - 60}px`,
      width: "320px",
      height: "340px",
    });
    document.body.appendChild(box);
    await new Promise((done) => setTimeout(done, 400));
    const seen = innerWidth;
    box.remove();
    return seen;
  });
  expect(width).toBe(screen.width);
  await page.context().close();
});

for (const screen of [SCREENS[0], SCREENS[2]]) {
  test(`at ${screen.width}x${screen.height} a finger removes an item, and every control in the panel is 44 px`, async ({
    browser,
  }, info) => {
    const page = await desktopAt(browser, info, screen);
    const panel = await openPanel(page, screen);
    const removes = panel.getByRole("button", { name: "Remove notification", exact: true });
    await expect(removes).toHaveCount(4);
    expect(await removes.first().evaluate((el) => getComputedStyle(el).opacity), "Remove shows at rest").toBe("1");

    const controls = [
      removes.first(),
      panel.getByRole("button", { name: "DND", exact: true }),
      panel.getByRole("button", { name: "Mark all read", exact: true }),
      panel.getByRole("button", { name: "Clear all", exact: true }),
    ];
    for (const [name, [w, h]] of Object.entries(await sizes(controls))) {
      expect(Math.min(w, h), `${name} is ${w}x${h}`).toBeGreaterThanOrEqual(TARGET);
    }

    await removes.first().tap();
    await expect(removes).toHaveCount(3);
    await page.context().close();
  });
}

test("a toast's dismiss and actions are 44 px on a phone", async ({ browser }, info) => {
  const screen = SCREENS[0];
  const page = await desktopAt(browser, info, screen);
  await page.evaluate(async () => {
    const path = "/src/shared/store/notificationStore.ts";
    const store = (await import(/* @vite-ignore */ path)) as {
      notify: (n: { title: string; level: "warning"; actions: { label: string; payload: null }[] }) => void;
    };
    store.notify({
      title: "Disk almost full",
      level: "warning",
      actions: [
        { label: "Open Files", payload: null },
        { label: "Later", payload: null },
      ],
    });
  });
  const toast = page.getByRole("status").filter({ hasText: "Disk almost full" });
  await expect(toast).toBeVisible();
  const controls = [
    toast.getByRole("button", { name: "Dismiss notification", exact: true }),
    toast.getByRole("button", { name: "Open Files", exact: true }),
    toast.getByRole("button", { name: "Later", exact: true }),
  ];
  const seen = await sizes(controls);
  expect(seen["Dismiss notification"]?.[0] ?? 0, "the dismiss's width").toBeGreaterThanOrEqual(TARGET);
  for (const [name, [, h]] of Object.entries(seen)) expect(h, `${name}'s height`).toBeGreaterThanOrEqual(TARGET);
  const box = await toast.boundingBox();
  expect(onScreen(box, screen), `the toast at ${JSON.stringify(box)}`).toBe(true);
  await controls[0].tap();
  await expect(toast).toBeHidden();
  await page.context().close();
});

for (const screen of [SCREENS[0], SCREENS[4]]) {
  const shown = screen.width < 600 ? 1 : 2;
  test(`two notifications raised together at ${screen.width}x${screen.height} show ${shown === 1 ? "one toast" : "two toasts"}, and the panel has both`, async ({
    browser,
  }, info) => {
    const page = await desktopAt(browser, info, screen);
    await page.evaluate(async () => {
      const path = "/src/shared/store/notificationStore.ts";
      const store = (await import(/* @vite-ignore */ path)) as { notify: (n: { title: string }) => void };
      store.notify({ title: "First of two" });
      store.notify({ title: "Second of two" });
    });
    const toasts = page.getByRole("status").filter({ hasText: "of two" });
    await expect(toasts.filter({ hasText: "First of two" })).toBeVisible();
    await expect(toasts).toHaveCount(shown);
    const panel = await openPanel(page, screen);
    await expect(panel.getByText("First of two")).toBeVisible();
    await expect(panel.getByText("Second of two")).toBeVisible();
    await page.context().close();
  });
}
