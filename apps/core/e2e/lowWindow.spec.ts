import { expect, test, type Page } from "@playwright/test";
import { focusRing, openDesktop } from "./desktop";

// A dialog in a window too low for it, such as a phone on its side with the keyboard open, scrolls its body under a
// title band that stays.

test.beforeEach(async ({ page }, info) => {
  test.skip(!["phone-390", "desktop-1280"].includes(info.project.name), "a phone and a desktop are enough");
  await openDesktop(page);
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 200 });
  // A phone this low has its keyboard up, which takes the taskbar and the room a dialog keeps clear for it. No
  // emulation shows a keyboard, so the test takes both away itself.
  if (info.project.name === "phone-390") {
    await page.addStyleTag({ content: ":root { --k-dialog-inset: 0px } [data-testid=taskbar] { display: none }" });
  }
});

async function wheel(page: Page, by: number): Promise<void> {
  const box = (await page.getByRole("dialog").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, by);
}

test("the power menu scrolls to Cancel and back to its first button", async ({ page }) => {
  await page.keyboard.press("Control+Alt+End");
  const dialog = page.getByRole("dialog", { name: "Power" });
  const first = dialog.locator("[data-autofocus]");
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const title = dialog.getByRole("heading", { name: "Power" });
  await expect(first).toBeInViewport({ ratio: 1 });
  await expect(cancel).not.toBeInViewport({ ratio: 1 });

  await wheel(page, 2000);
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await expect(title).toBeInViewport({ ratio: 1 });

  await wheel(page, -2000);
  await expect(first).toBeInViewport({ ratio: 1 });

  await wheel(page, 2000);
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await cancel.click();
  await expect(dialog).toBeHidden();
});

test("Tab reaches a body with no control in it, which the keys then scroll", async ({ page }) => {
  await page.keyboard.press("F1");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  const body = dialog.locator("[data-dialog-body]");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(body).toBeFocused();
  expect((await focusRing(page)).width, "the focus ring").toBeGreaterThanOrEqual(2);

  await page.keyboard.press("End");
  await expect
    .poll(() => body.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop), { message: "at its end" })
    .toBeLessThanOrEqual(1);
  expect(await body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});
