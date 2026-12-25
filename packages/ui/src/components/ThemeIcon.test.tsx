// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ThemeIcon, forgetThemeIcons } from "./ThemeIcon";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The page's plain requests, each answered by hand: a status, or null for a connection that is lost. */
let questions: { url: string; reply: (status: number | null) => Promise<void> }[] = [];
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  questions = [];
  vi.stubGlobal(
    "fetch",
    (url: string) =>
      new Promise<Response>((resolve, reject) => {
        const reply = (status: number | null) =>
          act(async () => {
            if (status === null) reject(new TypeError("Failed to fetch"));
            else resolve(new Response(null, { status }));
          });
        questions.push({ url, reply });
      }),
  );
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  act(() => forgetThemeIcons({ keepPictures: false }));
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (...urls: string[]) =>
  act(() =>
    root.render(
      urls.map((url, i) => (
        <ThemeIcon key={`${url} ${i}`} url={url} id={url} size={16}>
          <svg />
        </ThemeIcon>
      )),
    ),
  );
/** The images on their way: they are hidden until they are here. */
const hidden = () => [...host.querySelectorAll("img")].filter((i) => i.style.display === "none");
const asking = () => hidden().map((i) => i.getAttribute("src"));
/** What a person sees: our drawing, or a theme's file by its address. */
const seen = () =>
  [...host.querySelectorAll("svg, img")]
    .filter((el) => !hidden().includes(el as HTMLImageElement))
    .map((el) => (el.tagName === "IMG" ? el.getAttribute("src") : "ours"));
const image = (url: string, type: "load" | "error"): void =>
  act(() => {
    const img = hidden().find((i) => i.getAttribute("src") === url);
    if (!img) throw new Error(`no image asks for ${url}`);
    img.dispatchEvent(new Event(type));
  });
const after = (seconds: number): void =>
  act(() => {
    vi.advanceTimersByTime(seconds * 1000);
  });
/** The image fails and so does the plain request. */
const lose = async (url: string) => {
  image(url, "error");
  await questions[questions.length - 1].reply(null);
};

describe("a theme's icon whose image failed", () => {
  it("keeps our drawing and is asked for again once the connection is back", async () => {
    show("/folder");
    await lose("/folder");
    expect(seen()).toEqual(["ours"]);
    after(4.9);
    expect(asking()).toEqual([]);
    after(0.1);
    expect(asking()).toEqual(["/folder"]);
    expect(seen()).toEqual(["ours"]);
    image("/folder", "load");
    expect(seen()).toEqual(["/folder"]);
    after(600);
    expect(questions).toHaveLength(1);
  });

  it("is asked for once, and once why, when the theme doesn't have it", async () => {
    show("/none");
    image("/none", "error");
    await questions[0].reply(404);
    after(600);
    expect(asking()).toEqual([]);
    expect(questions.map((q) => q.url)).toEqual(["/none"]);
    expect(seen()).toEqual(["ours"]);
  });

  it("waits twice as long each time, a minute at most, and starts at 5 s again after an answer", async () => {
    show("/a", "/b");
    for (const wait of [5, 10, 20, 40, 60, 60]) {
      await lose("/a");
      await lose("/b");
      after(wait - 0.1);
      expect(asking()).toEqual([]);
      after(0.1);
      expect(asking()).toEqual(["/a", "/b"]);
    }
    image("/a", "load");
    await lose("/b");
    after(5);
    expect(asking()).toEqual(["/b"]);
  });

  it("counts every answer but a 404 as a lost connection, and a request that never ends too", async () => {
    show("/busy", "/ok", "/silent");
    image("/busy", "error");
    await questions[0].reply(503);
    image("/ok", "error");
    await questions[1].reply(200);
    image("/silent", "error");
    after(5);
    expect(asking()).toEqual(["/busy", "/ok", "/silent"]);
  });

  it("is asked for in one round with every other address that was lost", async () => {
    show("/a", "/b");
    await lose("/a");
    after(3);
    await lose("/b");
    after(2);
    expect(asking()).toEqual(["/a", "/b"]);
    await lose("/a");
    await lose("/b");
    after(5);
    expect(asking()).toEqual([]);
  });

  it("is asked for once by two icons with one address, and both draw it", async () => {
    show("/folder", "/folder");
    await lose("/folder");
    expect(questions).toHaveLength(1);
    after(5);
    expect(asking()).toEqual(["/folder"]);
    image("/folder", "load");
    expect(seen()).toEqual(["/folder", "/folder"]);
  });

  it("is not asked for while no icon shows it, and at once when one does again", async () => {
    show("/folder");
    await lose("/folder");
    show();
    after(60);
    expect(asking()).toEqual([]);
    show("/folder");
    expect(asking()).toEqual(["/folder"]);
  });

  it("is asked for at once when the set changes, and the wait is over", async () => {
    show("/folder");
    await lose("/folder");
    after(5);
    await lose("/folder");
    act(() => forgetThemeIcons({ keepPictures: true }));
    expect(asking()).toEqual(["/folder"]);
    image("/folder", "error");
    const late = questions[questions.length - 1];
    act(() => forgetThemeIcons({ keepPictures: true }));
    image("/folder", "error");
    await late.reply(404);
    after(4.9);
    expect(asking()).toEqual([]);
    after(0.1);
    expect(asking()).toEqual(["/folder"]);
  });
});
