import { expect, test } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

test.beforeEach(() => {
  test.skip(!test.info().project.name.startsWith("phone"), "the taskbar's phone widths are checked on a phone");
});

test("the taskbar buttons are 48 px wide on a phone and 44 px at 380 px and under", async ({ page }) => {
  const width = test.info().project.use.viewport?.width ?? 0;
  const want = width <= 380 ? 44 : 48;
  await openDesktop(page);
  await openFromStart(page, "Calculator");
  await openFromStart(page, "Clock");

  const taskbar = page.getByTestId("taskbar");
  const buttons = [
    taskbar.getByRole("button", { name: "Start", exact: true }),
    taskbar.getByRole("button", { name: "Search", exact: true }),
    taskbar.getByRole("button", { name: /^Windows, \d+ open/ }),
    taskbar.getByRole("button", { name: /^Notifications/ }),
    taskbar.getByRole("button", { name: /^Workspace \d of \d/ }),
  ];
  for (const button of buttons) {
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box?.width, (await button.getAttribute("aria-label")) ?? "").toBeCloseTo(want, 0);
  }
});
