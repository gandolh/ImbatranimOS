import { expect, test, type Locator, type Page } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

// Five hand-rolled controls reach the 44 px touch floor on a touch screen and keep their mouse sizes on a desktop:
// Calendar's view switch, Notepad's "start a new file" link, Snipping Tool's rows, System Log's rows and Settings'
// "Find a file type" field.

const FLOOR = 44;
// Mouse heights measured on 1.594 at 1280x800 before the change.
const MOUSE = { calendarSwitch: 21.5, snippingRow: 31, logRow: 36.5, findField: 24.5 };

async function height(loc: Locator): Promise<number> {
  const box = await loc.boundingBox();
  if (!box) throw new Error("control has no box");
  return box.height;
}

async function open(page: Page, name: string): Promise<Locator> {
  await openDesktop(page);
  return openFromStart(page, name);
}

async function calendarSwitch(page: Page): Promise<Locator> {
  const win = await open(page, "Calendar");
  return win.getByRole("button", { name: "week", exact: true });
}

async function snippingRow(page: Page): Promise<Locator> {
  const win = await open(page, "Snipping Tool");
  return win.getByRole("button", { name: /^Whole desktop$/ });
}

async function logRow(page: Page): Promise<Locator> {
  const win = await open(page, "System Log");
  const row = win.locator("button[aria-expanded]").first();
  await expect(row).toBeVisible({ timeout: 15_000 });
  return row;
}

async function findField(page: Page): Promise<Locator> {
  const win = await open(page, "Settings");
  await win.getByRole("heading", { name: "Default apps" }).scrollIntoViewIfNeeded();
  const field = win.getByRole("textbox", { name: "Find a file type" });
  await field.scrollIntoViewIfNeeded();
  await expect(field).toBeVisible();
  // the field sits in a bordered wrapper: its height is the control's
  return field.locator("xpath=..");
}

test.describe("on a touch screen", () => {
  test.skip(({ isMobile }) => !isMobile, "a phone check");

  test("Calendar's Month, Week and Agenda switch is 44 px tall", async ({ page }) => {
    expect(await height(await calendarSwitch(page))).toBeGreaterThanOrEqual(FLOOR);
  });

  test("Snipping Tool's capture rows are 44 px tall", async ({ page }) => {
    expect(await height(await snippingRow(page))).toBeGreaterThanOrEqual(FLOOR);
  });

  test("System Log's rows are 44 px tall", async ({ page }) => {
    expect(await height(await logRow(page))).toBeGreaterThanOrEqual(FLOOR);
  });

  test("Settings' Find a file type field is 44 px tall", async ({ page }) => {
    expect(await height(await findField(page))).toBeGreaterThanOrEqual(FLOOR);
  });

  test("Notepad's start-a-new-file link has a 44 px hit area and the layout stays put", async ({ page }) => {
    const win = await open(page, "Notepad");
    const link = win.getByRole("button", { name: "or start a new file in a new window" });
    await expect(link).toBeVisible();
    const box = (await link.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    for (const dy of [-(FLOOR / 2 - 1), FLOOR / 2 - 1]) {
      const hit = await page.evaluate(
        ([x, y]) => {
          const el = document.elementFromPoint(x!, y!);
          return el?.closest("button")?.textContent ?? null;
        },
        [cx, cy + dy],
      );
      expect(hit, `a point ${dy} px from the link's centre`).toBe("or start a new file in a new window");
    }
    expect(box.height, "the visible link keeps its size").toBeLessThan(FLOOR);
  });
});

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "a desktop check");

  test("the five controls keep today's sizes", async ({ page }) => {
    const sizes = {
      calendarSwitch: await height(await calendarSwitch(page)),
      snippingRow: await height(await snippingRow(page)),
      logRow: await height(await logRow(page)),
      findField: await height(await findField(page)),
    };
    expect(sizes).toEqual(MOUSE);
    const win = await open(page, "Notepad");
    const link = win.getByRole("button", { name: "or start a new file in a new window" });
    expect(await height(link)).toBeLessThan(24);
    const box = (await link.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest("button")?.textContent ?? null,
      [box.x + box.width / 2, box.y + box.height / 2 + 15],
    );
    expect(hit, "no extended hit area with a mouse").not.toBe("or start a new file in a new window");
  });
});
