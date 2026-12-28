import { expect, test, type Locator, type Page } from "@playwright/test";
import { openDesktop, openFromStart } from "./desktop";

// The Media Player with a queue: no control is ever out of reach, whatever the width of its window. On a phone the film
// has the whole width, the controls are under it and the queue is below them; in a wide window the queue is beside it.

/** Two workers may run this file at once, each with a folder of its own. */
const RUN = process.env.TEST_PARALLEL_INDEX ?? "0";
const BASE = `zz-e2e-media-player-${RUN}`;
const TRACKS = Array.from({ length: 10 }, (_, i) => `zz-e2e-lake-${RUN}-${String(i + 1).padStart(2, "0")}.webm`);
const FILM = TRACKS[4];
const BROKEN = `zz-e2e-lake-${RUN}-broken.mp3`;
const SONG = `zz-e2e-lake-${RUN}-song.wav`;
const SILENT = `zz-e2e-lake-${RUN}-silent.mkv`;
const QUEUE = "Queue · 13";
/** One second of one colour, 320 by 180: narrower than a phone, as an old film is. */
const PICTURE = Buffer.from(
  "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAIREU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggERTbuMU6uEHFO7a1OsggHp7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiECPQAAAAAAAFlSua8auAQAAAAAAAD3XgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSGhVZfVlA5g4EBI+ODhB3NZQDgAQAAAAAAAAqwggFAuoG0moECElTDZ+NzcwEAAAAAAABZY8CLY8WIAAAAAAAAAAFnyAEAAAAAAAAcRaOHRU5DT0RFUkSHj0xhdmMgbGlidnB4LXZwOWfIokWjiERVUkFUSU9ORIeUMDA6MDA6MDEuMDAwMDAwMDAwAAAfQ7Z16+eBAKOygQAAgIJJg0IAE/ALNgA4JBwYRAAAUGH2MAAAZxmCY/////5ogf///ZGOoqUZuqIwBoCjsoEB9ICCSYNCABPwCzYAOCQcGEQAAFBh9jAAAGcZgmP////+aIH///2RjqKlGbqiMAaAHFO7a6O7j7OBALeK94EB8YIBefCBA7uQs4IB9LeK94EB8YIBefCBNw==",
  "base64",
);
/** The same length and size, with a track of DTS sound, which no browser plays. */
const PICTURE_WITH_DTS = Buffer.from(
  "GkXfo6NChoEBQveBAULygQRC84EIQoKIbWF0cm9za2FCh4EEQoWBAhhTgGcBAAAAAAAChRFNm3TAv4TUEHkNTbuLU6uEFUmpZlOsgaFNu4tTq4QWVK5rU6yBzE27jFOrhBJUw2dTrIIBXE27jFOrhBxTu2tTrIICaewBAAAAAAAAUwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFUmpZqa/hFqKZDUq17GDD0JATYCETGF2ZldBhExhdmZEiYhAj0AAAAAAABZUrmtAir+EQgr5Ya4BAAAAAAAAPdeBAXPFiAAAAAAAAAABnIEAIrWcg3VuZIaFVl9WUDmDgQEj44OEO5rKAOABAAAAAAAACrCCAUC6gbSagQKuAQAAAAAAADXXgQJzxYgAAAAAAAAAApyBACK1nIN1bmSGhUFfRFRTg4EC4ZGfgQG1iEC/QAAAAAAAYmSBIBJUw2dAxb+EJVfRTHNzAQAAAAAAAFljwItjxYgAAAAAAAAAAWfIAQAAAAAAABxFo4dFTkNPREVSRIePTGF2YyBsaWJ2cHgtdnA5Z8iiRaOIRFVSQVRJT05Eh5QwMDowMDowMS4wMDAwMDAwMDAAAHNzAQAAAAAAAFJjwItjxYgAAAAAAAAAAmfIAQAAAAAAABVFo4dFTkNPREVSRIeITGF2YyBkY2FnyKJFo4hEVVJBVElPTkSHlDAwOjAwOjAwLjAwMDAwMDAwMAAAH0O2db2/hIKGkSrngQCjsoEAAICCSYNCABPwCzYAOCQcGEIAADBwAAB8ix//2rQN/+dIP+s3HPNsoupple7XCOgAHFO7a5e/hKRG1UK7j7OBALeK94EB8YICJ/CBCQ==",
  "base64",
);
/** Ninety seconds of silence, long enough to be gone on with. */
const SILENCE = (() => {
  const [rate, samples] = [8000, 8000 * 90];
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + samples, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.write("data", 36);
  head.writeUInt32LE(samples, 40);
  return Buffer.concat([head, Buffer.alloc(samples, 128)]);
})();
const CONTROLS = [
  "Previous track",
  "Back 5 seconds",
  "Play",
  "Forward 5 seconds",
  "Next track",
  "Shuffle",
  "Repeat: off",
  "Subtitles",
  "Playback speed",
  "Mute",
  "Volume",
  "Fullscreen",
];

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  await page.request.post("/api/files/directory", { data: { root: "home", path: BASE } });
  const files: Record<string, Buffer> = Object.fromEntries(TRACKS.map((name) => [name, PICTURE]));
  files[BROKEN] = Buffer.from("no song");
  files[SONG] = SILENCE;
  files[SILENT] = PICTURE_WITH_DTS;
  files[FILM.replace(".webm", ".srt")] = Buffer.from("1\n00:00:00,000 --> 00:00:01,000\nThe wind turns.\n");
  for (const [name, buffer] of Object.entries(files)) {
    const file = { name, mimeType: "application/octet-stream", buffer };
    const res = await page.request.post("/api/files/upload", {
      multipart: { root: "home", path: `${BASE}/${name}`, file },
    });
    expect(res.ok(), `made ${name}`).toBe(true);
  }
  await context.close();
});

/** Each test starts with an empty desktop: a new tab would go on with the windows another one left. */
test.beforeEach(({ page }) => page.route("**/api/desktop-sessions/**", (route) => route.abort()));

test.afterAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  await page.goto("/");
  await page.request.delete(`/api/files?root=home&path=${encodeURIComponent(BASE)}`);
  await context.close();
});

async function openTrack(page: Page, name: string): Promise<Locator> {
  await openDesktop(page);
  // Start shows a file it found in its folder; there it opens as everybody opens one.
  const entry = (await openFromStart(page, name)).locator(`[data-entry-path="${BASE}/${name}"]`);
  await (test.info().project.use.hasTouch ? entry.tap() : entry.dblclick());
  const win = page.locator('[data-app-id="media-player"]').filter({ hasText: TRACKS[0] });
  await expect(win.getByText(QUEUE)).toBeVisible();
  if (name === FILM) await expect(win.getByRole("button", { name: "Subtitles" })).toBeVisible();
  return win;
}

/** The controls in the order a keyboard meets them, and those a finger or a mouse can't get at. */
async function reach(win: Locator): Promise<{ controls: string[]; lost: string[] }> {
  return win.evaluate((el, names) => {
    const frame = el.getBoundingClientRect();
    const shown = [...el.querySelectorAll<HTMLElement>("[aria-label]")]
      .filter((control) => names.includes(control.getAttribute("aria-label")!))
      .filter((control) => control.getBoundingClientRect().width > 0);
    const lost = shown.filter((control) => {
      const box = control.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const seen = control.contains(hit) || control.parentElement!.contains(hit);
      return !seen || box.left < frame.left || box.right > frame.right || box.bottom > frame.bottom;
    });
    const name = (control: HTMLElement) => control.getAttribute("aria-label")!;
    return { controls: shown.map(name), lost: lost.map(name) };
  }, CONTROLS);
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;
const list = (win: Locator) => win.getByRole("list");
const row = (win: Locator, name: string) => list(win).getByRole("button", { name });

/** A window made as wide as `width` by its right edge. */
async function resize(page: Page, win: Locator, width: number): Promise<void> {
  const edge = await boxOf(win.locator(".cursor-e-resize"));
  const at = { x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + width - (await boxOf(win)).width, at.y, { steps: 3 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await boxOf(win)).width)).toBe(width);
}

test.describe("on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "a phone check");

  test("every control is in reach of a finger, and the volume is the phone's own", async ({ page }) => {
    const win = await openTrack(page, FILM);
    const { controls, lost } = await reach(win);
    expect(lost).toEqual([]);
    expect(controls).toEqual(CONTROLS.filter((name) => name !== "Volume"));
    for (const name of controls) {
      const box = await boxOf(win.getByLabel(name, { exact: true }));
      expect(box.height, name).toBeGreaterThanOrEqual(44);
    }
    expect((await boxOf(row(win, FILM))).height).toBeGreaterThanOrEqual(44);
  });

  test("the film has the whole width, with the controls and then the queue under it", async ({ page }) => {
    const win = await openTrack(page, FILM);
    const film = await boxOf(win.locator("video"));
    const inside = (await boxOf(win)).width - 2;
    expect(film.width).toBe(inside);
    expect(film.height).toBeCloseTo((inside * 9) / 16, 0);
    const play = await boxOf(win.getByRole("button", { name: "Play" }));
    const shuffle = await boxOf(win.getByRole("button", { name: "Shuffle" }));
    const queue = await boxOf(win.getByText(QUEUE));
    expect(play.x + play.width / 2).toBeCloseTo(film.x + film.width / 2, 0);
    const tops = [film.y + film.height, play.y, shuffle.y, queue.y];
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    expect((await boxOf(list(win))).width).toBeGreaterThan(inside - 10);
    // The queue scrolls by itself: its last row comes into view, and the controls stay where they are.
    const last = row(win, SONG);
    await last.scrollIntoViewIfNeeded();
    expect((await boxOf(last)).y).toBeGreaterThan(queue.y);
    expect(await boxOf(win.getByRole("button", { name: "Play" }))).toEqual(play);
  });

  test("a turn of the phone puts the queue beside the film, and the row keeps the focus", async ({ page }) => {
    const win = await openTrack(page, FILM);
    const last = row(win, TRACKS[9]);
    await last.focus();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await boxOf(list(win))).x).toBeGreaterThan(600);
    expect((await boxOf(win.locator("video"))).x).toBeLessThan(600);
    await expect(last).toBeFocused();
    expect((await reach(win)).lost).toEqual([]);
    await expect(win.getByLabel("Volume", { exact: true })).toBeHidden();
  });

  test("a song that goes on where it was left shows its note whole under the word about it", async ({ page }) => {
    const prefs = JSON.stringify({ resume: { [`home:${BASE}/${SONG}`]: 70 } });
    await page.addInitScript((kept) => localStorage.setItem("imbatranim:media-player:prefs", kept), prefs);
    const win = await openTrack(page, SONG);
    const word = await boxOf(win.getByText("Resumed at 1:10").locator(".."));
    const note = await boxOf(win.locator("audio + div svg"));
    expect(word.y + word.height).toBeLessThanOrEqual(note.y);
  });

  test("the word about a film's missing sound stays on the film, and a finger closes it", async ({ page }) => {
    const win = await openTrack(page, SILENT);
    const said = win.getByText("This film's sound is DTS, which this browser can't play.");
    await expect(said).toBeVisible();
    const note = said.locator("..");
    const [frame, film, word] = [await boxOf(win), await boxOf(win.locator("video")), await boxOf(note)];
    expect(word.x).toBeGreaterThanOrEqual(frame.x + 7);
    expect(word.x + word.width).toBeLessThanOrEqual(frame.x + frame.width - 7);
    expect(word.y).toBeGreaterThanOrEqual(film.y);
    expect(word.y + word.height).toBeLessThan(film.y + film.height);
    expect((await reach(win)).lost).toEqual([]);
    const close = note.getByRole("button", { name: "Close" });
    const target = await boxOf(close);
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await close.tap();
    await expect(said).toHaveCount(0);
  });

  test("what is said of a song that can't be played stays clear of the controls", async ({ page }) => {
    const win = await openTrack(page, BROKEN);
    const download = await boxOf(win.getByRole("button", { name: "Download instead" }));
    const said = await boxOf(win.getByText(/can’t play this file format/));
    const sign = await boxOf(win.locator("svg.text-error"));
    const [bar, seek] = [await boxOf(win.getByTitle("Close")), await boxOf(win.getByRole("slider", { name: "Seek" }))];
    expect([sign.width, sign.height]).toEqual([32, 32]);
    expect(sign.y).toBeGreaterThan(bar.y + bar.height);
    expect(said.y).toBeGreaterThan(sign.y + sign.height);
    expect(download.y + download.height).toBeLessThan(seek.y);
  });
});

test.describe("on a desktop", () => {
  test.skip(({ isMobile }) => isMobile, "a desktop check");

  test("no width of the window cuts a control off, and the queue is beside a film with room for it", async ({
    page,
  }) => {
    const win = await openTrack(page, FILM);
    const isBeside = async () => (await boxOf(list(win))).y < (await boxOf(win.locator("video"))).y + 60;
    expect(await isBeside()).toBe(true);
    for (const width of [560, 540, 500, 460, 430, 400, 360]) {
      await resize(page, win, width);
      expect({ width, ...(await reach(win)) }).toEqual({ width, controls: CONTROLS, lost: [] });
      if (!(await isBeside())) expect((await boxOf(win.locator("video"))).height).toBeLessThan(420 / 2);
    }
    expect(await isBeside()).toBe(false);
    const [previous, fullscreen] = [win.getByLabel("Previous track"), win.getByLabel("Fullscreen")];
    expect((await boxOf(previous)).y).toBeCloseTo((await boxOf(fullscreen)).y, 0);
  });

  test("full screen from a narrow window is the whole screen", async ({ page }) => {
    const win = await openTrack(page, FILM);
    await resize(page, win, 360);
    const small = await boxOf(win.locator("video"));
    await win.getByLabel("Fullscreen").click();
    await expect
      .poll(() => page.evaluate(() => document.fullscreenElement?.clientHeight))
      .toBe(page.viewportSize()!.height);
    const large = await boxOf(win.locator("video"));
    expect([small.width, large.width, large.height]).toEqual([358, 320, 180]);
  });
});
