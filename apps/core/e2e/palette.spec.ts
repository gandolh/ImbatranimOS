import { expect, test } from "@playwright/test";
import { openDesktop } from "./desktop";

// A file found deep in the home folder: its path has no break in 200 characters, so only an ellipsis keeps it in
// its row. The search answer is stubbed so the spec does not write into the machine's real home.
const NAME = "QuarterlyRevenueForecastWithRegionalBreakdown.md";
const DEEP = `projects/${"AFolderWithAVeryLongNameAndNoBreaks".repeat(5)}/${NAME}`;

test("a long path stays in its row, and on touch every row takes a finger", async ({ page }, info) => {
  await page.route("**/api/files/search**", (route) =>
    route.fulfill({ json: { items: [{ name: NAME, path: DEEP, type: "file" }], truncated: false } }),
  );
  await openDesktop(page);
  await page.getByTestId("taskbar").getByRole("button", { name: "Search", exact: true }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("textbox").fill("quarterly");
  await expect(palette.getByRole("option").filter({ hasText: NAME })).toBeVisible();

  const list = palette.getByRole("listbox", { name: "Command palette results" }).locator("..");
  const [scrollWidth, width] = await list.evaluate((el) => [el.scrollWidth, el.clientWidth]);
  expect(scrollWidth, "the results never scroll sideways").toBeLessThanOrEqual(width);

  if (info.project.name.startsWith("phone")) {
    for (const row of await palette.getByRole("option").all()) {
      expect((await row.boundingBox())?.height, "a result row").toBeGreaterThanOrEqual(44);
    }
    const field = palette.getByRole("textbox");
    expect((await field.boundingBox())?.height, "the field").toBeGreaterThanOrEqual(44);
  }
});
