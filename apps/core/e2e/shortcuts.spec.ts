import { expect, test } from "@playwright/test";
import { openDesktop } from "./desktop";

// A shortcut row whose key badges don't fit beside its description puts them on their own line under it, left-aligned;
// a row that fits keeps them to the right.

test("the power menu row keeps its words together and its badges inside the box", async ({ page }, info) => {
  test.skip(!["phone-390", "desktop-1280"].includes(info.project.name), "a phone and a desktop are enough");
  await openDesktop(page);
  await page.keyboard.press("F1");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();

  const m = await dialog.evaluate((el) => {
    const title = [...el.querySelectorAll("div")].find((d) => d.textContent === "Open the power menu")!;
    const row = title.parentElement!.parentElement!;
    const box = row.getBoundingClientRect();
    const t = title.getBoundingClientRect();
    const keys = [...row.querySelectorAll("kbd")].map((k) => k.getBoundingClientRect());
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
    return {
      titleLines: Math.round(t.height / lineHeight),
      keysRight: Math.max(...keys.map((k) => k.right)),
      boxRight: box.right,
      keysTop: Math.min(...keys.map((k) => k.top)),
      titleBottom: t.bottom,
      keysLeft: Math.min(...keys.map((k) => k.left)),
      titleLeft: t.left,
      titleRight: t.right,
    };
  });
  expect(m.keysRight, "no badge runs past the box").toBeLessThanOrEqual(m.boxRight);
  expect(m.titleLines, "the description stays on one line").toBe(1);
  if (info.project.name === "phone-390") {
    expect(m.keysTop, "the badges sit under the description").toBeGreaterThanOrEqual(m.titleBottom);
    expect(m.keysLeft, "left-aligned").toBeLessThanOrEqual(m.titleLeft + 1);
  } else {
    expect(m.keysLeft, "the badges stay to the right of the description").toBeGreaterThanOrEqual(m.titleRight);
  }
});
