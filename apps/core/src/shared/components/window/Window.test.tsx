// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LazyMotion } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  setMinSizeResolver,
  titleBarHeight,
  topVisibleWindowId,
  useWindowStore,
  type SnapRegion,
  type WindowInstance,
} from "../../store/windowStore";
import { useAuthStore } from "../../../modules/auth/store/authStore";
import { useLinuxWindowsStore } from "../../../modules/linux-windows/linuxWindowsStore";
import { motionFeatures } from "../../../lib/motionReady";
import { Window } from "./Window";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function win(id: string, z: number, over: Partial<WindowInstance> = {}): WindowInstance {
  return {
    id,
    appId: id,
    title: `Window ${id}`,
    workspaceId: 1,
    isVisible: true,
    isMaximized: false,
    position: { x: 0, y: 0 },
    size: { width: 400, height: 300 },
    zIndex: z,
    ...over,
  };
}

let container: HTMLDivElement;
let root: Root;

function renderA(action: () => void) {
  act(() =>
    root.render(
      <Window windowId="a" minSize={{ width: 100, height: 100 }} isFocused={false}>
        <p data-testid="body">content</p>
        <button data-testid="open" onClick={action}>
          Open
        </button>
      </Window>,
    ),
  );
}

const click = (testId: string) => {
  const el = container.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
  act(() => el.click());
};

beforeEach(() => {
  useAuthStore.setState({ authenticated: true, everAuthenticated: true, locked: false });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a click in a window", () => {
  it("leaves an already open window it raised in front", () => {
    useWindowStore.setState({
      windows: [win("a", 2), win("b", 1)],
      nextZIndex: 3,
      activeWorkspace: 1,
    });
    renderA(() => useWindowStore.getState().focusWindow("b"));
    click("open");
    expect(topVisibleWindowId()).toBe("b");
  });

  it("leaves a window it opened in front", () => {
    useWindowStore.setState({ windows: [win("a", 1)], nextZIndex: 2, activeWorkspace: 1 });
    let opened = "";
    renderA(() => {
      opened = useWindowStore
        .getState()
        .openWindow("calculator", "Calculator", { width: 300, height: 300 }, { width: 100, height: 100 });
    });
    click("open");
    expect(opened).not.toBe("");
    expect(topVisibleWindowId()).toBe(opened);
  });

  it("raises a background window when its content is clicked", () => {
    useWindowStore.setState({
      windows: [win("a", 1), win("b", 2)],
      nextZIndex: 3,
      activeWorkspace: 1,
    });
    renderA(() => {});
    click("body");
    expect(topVisibleWindowId()).toBe("a");
  });

  it("raises a background window when its button only minimises another", () => {
    useWindowStore.setState({
      windows: [win("a", 1), win("b", 2), win("t", 3)],
      nextZIndex: 4,
      activeWorkspace: 1,
    });
    renderA(() => useWindowStore.getState().hideWindow("t"));
    click("open");
    expect(topVisibleWindowId()).toBe("a");
  });

  it("mints no z for a click in the window already on top", () => {
    useWindowStore.setState({
      windows: [win("a", 2), win("b", 1)],
      nextZIndex: 3,
      activeWorkspace: 1,
    });
    renderA(() => {});
    click("body");
    expect(useWindowStore.getState().nextZIndex).toBe(3);
    expect(topVisibleWindowId()).toBe("a");
  });
});

describe("a window with a modal dialog", () => {
  it("hands a press to the dialog, with the keyboard", async () => {
    useWindowStore.setState({
      windows: [win("a", 1), win("save", 2, { parentId: "a", modal: true }), win("b", 3)],
      nextZIndex: 4,
      activeWorkspace: 1,
    });
    renderA(() => undefined);
    const dialog = document.createElement("div");
    dialog.dataset.windowId = "save";
    dialog.innerHTML = '<div data-window-content="" tabindex="-1"><input /></div>';
    container.appendChild(dialog);
    click("body");
    expect(topVisibleWindowId()).toBe("save");
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    // A drag by the title bar can be dropped over the dialog, and then there is no click.
    const pointer = (type: string, x: number) =>
      Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 200 }), { pointerId: 1 });
    (document.activeElement as HTMLElement).blur();
    act(() => {
      container
        .querySelector<HTMLButtonElement>('button[title="Close"]')!
        .parentElement!.parentElement!.dispatchEvent(pointer("pointerdown", 10));
      window.dispatchEvent(pointer("pointermove", 60));
      window.dispatchEvent(pointer("pointerup", 60));
    });
    expect(useWindowStore.getState().windows.map((w) => w.position.x)).toEqual([50, 0, 0]);
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });
});

describe("a Linux app's frame-only window", () => {
  it("has the frame and no title bar when the app draws its own", () => {
    useWindowStore.setState({ windows: [win("a", 1)] });
    for (const frameOnly of [false, true]) {
      act(() =>
        root.render(
          <Window windowId="a" minSize={{ width: 100, height: 100 }} isFocused={false} frameOnly={frameOnly}>
            <p>content</p>
          </Window>,
        ),
      );
      const bar = container.querySelector<HTMLElement>("[data-window-content]")!.previousElementSibling as HTMLElement;
      expect(bar.style.display).toBe(frameOnly ? "none" : "");
      expect(container.querySelector('[data-window-id="a"]')).not.toBeNull();
    }
  });
});

describe("a title-band button on a touch-only screen", () => {
  // jsdom evaluates no media query; the walk at 768x1024 measures the result.
  it("is 44 px square and the band 48 px high", () => {
    useWindowStore.setState({ windows: [win("a", 1)], nextZIndex: 2, activeWorkspace: 1 });
    act(() =>
      root.render(
        <Window windowId="a" minSize={{ width: 100, height: 100 }} isFocused={false}>
          <p>content</p>
        </Window>,
      ),
    );
    const close = container.querySelector<HTMLButtonElement>('button[title="Close"]')!;
    expect(close.className).toContain("touch:h-[44px]");
    expect(close.className).toContain("touch:w-[44px]");
    expect(close.parentElement!.parentElement!.className).toContain("touch:h-[48px]");
  });
});

describe("the title bar's height", () => {
  const { innerWidth, matchMedia } = window;
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.matchMedia = matchMedia;
    document.documentElement.removeAttribute("data-os-theme");
  });

  it("is the one that a Linux app's window is sized with, in each look, on a touch screen and on a phone", () => {
    useWindowStore.setState({ windows: [win("a", 1)], nextZIndex: 2, activeWorkspace: 1 });
    renderA(() => undefined);
    const bar = container.querySelector('[title="Close"]')!.closest("[style]")!;
    const drawn = Object.fromEntries(
      [...bar.classList].flatMap((c) => {
        const [, variant, height] = /^(?:(\w+):)?h-\[(\d+)px\]$/.exec(c) ?? [];
        return height ? [[variant ?? "classic", Number(height)]] : [];
      }),
    );
    const sizedWith = (look: string, width: number, touch = false) => {
      document.documentElement.setAttribute("data-os-theme", look);
      window.innerWidth = width;
      window.matchMedia = ((query: string) => ({ matches: touch, media: query })) as unknown as typeof matchMedia;
      return titleBarHeight();
    };
    expect(drawn).toEqual({ classic: 30, apricot: 40, touch: 48, phone: 48 });
    expect(drawn).toEqual({
      classic: sizedWith("classic", 1280),
      apricot: sizedWith("apricot", 1280),
      touch: sizedWith("apricot", 1280, true),
      phone: sizedWith("apricot", 599),
    });
  });
});

describe("a window dragged by its title bar", () => {
  const pointer = (type: string, x: number, y: number) =>
    new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
  const dragged = () => useLinuxWindowsStore.getState().dragged;
  const place = () => useWindowStore.getState().windows[0]!.position;

  function renderDraggable() {
    useWindowStore.setState({
      windows: [win("a", 1, { position: { x: 40, y: 40 } })],
      nextZIndex: 2,
      activeWorkspace: 1,
    });
    act(() => {
      root.render(
        <Window windowId="a" minSize={{ width: 100, height: 100 }} isFocused={false}>
          <p>content</p>
        </Window>,
      );
    });
    return container.querySelector<HTMLButtonElement>('button[title="Close"]')!.parentElement!.parentElement!;
  }

  it("says so from the first move past the threshold to the drop, while the store still has its old place", () => {
    const band = renderDraggable();
    act(() => {
      band.dispatchEvent(pointer("pointerdown", 100, 50));
    });
    act(() => {
      window.dispatchEvent(pointer("pointermove", 102, 50));
    });
    expect(dragged()).toEqual([]);

    act(() => {
      window.dispatchEvent(pointer("pointermove", 300, 90));
    });
    expect(dragged()).toEqual(["a"]);
    expect(place()).toEqual({ x: 40, y: 40 });

    let placeWhenOver: { x: number; y: number } | null = null;
    const off = useLinuxWindowsStore.subscribe((s, prev) => {
      if (prev.dragged.length > 0 && s.dragged.length === 0) placeWhenOver = place();
    });
    act(() => {
      window.dispatchEvent(pointer("pointerup", 300, 90));
    });
    off();
    expect(dragged()).toEqual([]);
    expect(placeWhenOver).toEqual({ x: 240, y: 80 });
  });

  it("stops saying so when the window goes away in the middle of a drag", () => {
    const band = renderDraggable();
    act(() => {
      band.dispatchEvent(pointer("pointerdown", 100, 50));
    });
    act(() => {
      window.dispatchEvent(pointer("pointermove", 300, 90));
    });
    expect(dragged()).toEqual(["a"]);
    act(() => {
      root.render(<p>gone</p>);
    });
    expect(dragged()).toEqual([]);
  });
});

describe("a full-screen window's frame", () => {
  const { matchMedia } = window;
  afterEach(() => {
    window.matchMedia = matchMedia;
  });
  const frame = () => container.querySelector<HTMLElement>('[data-window-id="a"]')!;
  const box = () => {
    const { left, top, width, height } = frame().style;
    return [left, top, width, height];
  };
  const titleBarShown = () => {
    const bar = container.querySelector('[title="Close"]')!.closest<HTMLElement>("[style]")!;
    return bar.style.display !== "none";
  };
  const place = { position: { x: 40, y: 30 }, size: { width: 400, height: 300 } };

  it("is the app alone over the whole tab, and its own again at its place afterwards", () => {
    useWindowStore.setState({ windows: [win("a", 1, place)], nextZIndex: 2, activeWorkspace: 1 });
    renderA(() => undefined);
    const edges = () => container.querySelectorAll('[class*="-resize"]').length;
    const shape = () => ["border", "rounded-window"].filter((c) => frame().classList.contains(c));
    const before = [box(), titleBarShown(), edges(), shape()];
    expect(before).toEqual([["40px", "30px", "400px", "300px"], true, 8, ["border", "rounded-window"]]);

    act(() => useWindowStore.getState().setFullScreen("a", true));
    expect([titleBarShown(), edges(), shape()]).toEqual([false, 0, []]);
    expect(box()).toEqual(["0px", "0px", "100%", "calc(100% - 0px)"]);

    act(() => useWindowStore.getState().setFullScreen("a", false));
    expect([box(), titleBarShown(), edges(), shape()]).toEqual(before);
  });

  it("ends above the taskbar on a touch-only screen", () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("pointer: coarse"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    })) as never;
    useWindowStore.setState({
      windows: [win("a", 1, { ...place, fullScreen: true })],
      nextZIndex: 2,
      activeWorkspace: 1,
    });
    renderA(() => undefined);
    expect(box()).toEqual(["0px", "0px", "100%", "calc(100% - 56px)"]);
  });
});

describe("the edge that snapped windows share", () => {
  const { innerWidth, innerHeight } = window;
  let frames: FrameRequestCallback[];
  const runFrames = () => act(() => frames.splice(0).forEach((f) => f(0)));

  beforeEach(() => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => frames.splice(0));
    HTMLElement.prototype.setPointerCapture = () => undefined;
    setMinSizeResolver((appId) => ({ width: appId === "b" ? 600 : 200, height: 100 }));
    useWindowStore.setState({
      windows: [win("a", 1), win("b", 2), win("c", 3)],
      nextZIndex: 4,
      activeWorkspace: 1,
      snapSplits: {},
      preSnapStates: {},
    });
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
    vi.unstubAllGlobals();
  });

  const snap = (regions: Record<string, SnapRegion>) => {
    for (const [id, region] of Object.entries(regions)) useWindowStore.getState().snapWindow(id, region);
    act(() =>
      root.render(
        <Window windowId="a" minSize={{ width: 200, height: 100 }} isFocused>
          <p />
        </Window>,
      ),
    );
  };
  const handle = (edges: string) => container.querySelector<HTMLElement>(`[class*="cursor-${edges}-resize"]`)!;
  const pointer = (target: EventTarget, type: string, x: number, y: number) =>
    act(() => {
      target.dispatchEvent(
        Object.assign(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }), { pointerId: 1 }),
      );
    });
  const drag = (edges: string, from: [number, number], to: [number, number]) => {
    pointer(handle(edges), "pointerdown", ...from);
    pointer(window, "pointermove", ...to);
    pointer(window, "pointerup", ...to);
  };
  const boxes = () =>
    useWindowStore.getState().windows.map((w) => [w.position.x, w.position.y, w.size.width, w.size.height]);

  it("moves both, once a frame and to where the pointer let go", () => {
    snap({ a: "left", c: "right" });
    pointer(handle("e"), "pointerdown", 799, 400);
    pointer(window, "pointermove", 900, 400);
    pointer(window, "pointermove", 1119, 420);
    expect(boxes()[0]).toEqual([0, 0, 800, 956]);
    expect(frames).toHaveLength(1);
    runFrames();
    expect([boxes()[0], boxes()[2]]).toEqual([
      [0, 0, 1120, 956],
      [1120, 0, 480, 956],
    ]);

    pointer(window, "pointermove", 639, 420);
    pointer(window, "pointerup", 639, 420);
    expect([boxes()[0], boxes()[2]]).toEqual([
      [0, 0, 640, 956],
      [640, 0, 960, 956],
    ]);
    pointer(window, "pointermove", 1000, 420);
    runFrames();
    expect(boxes()[0]![2]).toBe(640);
    expect(useWindowStore.getState().windows.map((w) => w.snapState)).toEqual(["left", undefined, "right"]);
  });

  it("stops where the other side's window is at its smallest, unless that one is minimised", () => {
    snap({ a: "left", b: "right" });
    drag("e", [799, 400], [1590, 400]);
    expect(boxes()[1]).toEqual([1000, 0, 600, 956]);
    act(() => useWindowStore.getState().hideWindow("b"));
    drag("e", [999, 400], [1590, 400]);
    expect(boxes()[0]).toEqual([0, 0, 1280, 956]);
  });

  it.each([
    ["classic", 624],
    ["apricot", 614],
  ])("stops where a Linux window under it is at its smallest, with our title bar in the %s look", (look, line) => {
    document.documentElement.setAttribute("data-os-theme", look);
    useLinuxWindowsStore.getState().add({
      toplevel: 7,
      windowId: "b",
      pid: 0,
      parent: null,
      modal: false,
      title: "b",
      appId: "foot",
      width: 400,
      height: 300,
      scale: 1,
      geometry: { x: 0, y: 0, width: 400, height: 300 },
      decorations: "server",
      min: { width: 100, height: 300 },
      max: { width: 0, height: 0 },
    });
    snap({ a: "tl", b: "bl" });
    drag("s", [400, 477], [400, 900]);
    expect([boxes()[0], boxes()[1]]).toEqual([
      [0, 0, 800, line],
      [0, line, 800, 956 - line],
    ]);
    act(() => useLinuxWindowsStore.getState().clear());
    document.documentElement.removeAttribute("data-os-theme");
  });

  it("moves both lines from the corner where they meet", () => {
    snap({ a: "tl", b: "bl", c: "right" });
    drag("se", [799, 477], [699, 577]);
    expect(boxes()).toEqual([
      [0, 0, 700, 578],
      [0, 578, 700, 378],
      [700, 0, 900, 956],
    ]);
  });

  it("goes back to the middle on a double click, and a click alone moves nothing", () => {
    snap({ a: "left", c: "right" });
    drag("e", [799, 400], [999, 400]);
    pointer(handle("e"), "pointerdown", 999, 400);
    pointer(window, "pointerup", 999, 400);
    expect(boxes()[0]).toEqual([0, 0, 1000, 956]);
    pointer(handle("e"), "dblclick", 999, 400);
    expect([boxes()[0], boxes()[2]]).toEqual([
      [0, 0, 800, 956],
      [800, 0, 800, 956],
    ]);
  });

  it("is dragged itself while text is selected, not that text", () => {
    snap({ a: "left", c: "right" });
    const textDrag = new Event("dragstart", { bubbles: true, cancelable: true });
    act(() => void handle("e").dispatchEvent(textDrag));
    expect(textDrag.defaultPrevented).toBe(true);
  });

  it("shows a window that is dragged to a side the room it will get there", () => {
    snap({ b: "left" });
    act(() => useWindowStore.getState().setSnapSplit(1, { x: 0.7, left: 0.5, right: 0.5 }));
    const bar = container.querySelector('[title="Close"]')!.closest("[style]")!;
    pointer(bar, "pointerdown", 100, 10);
    pointer(window, "pointermove", 1595, 400);
    const { left, width } = document.querySelector<HTMLElement>('[class~="bg-primary/10"]')!.style;
    expect([left, width]).toEqual(["1120px", "480px"]);
    pointer(window, "pointerup", 1595, 400);
    expect(boxes()[0]).toEqual([1120, 0, 480, 956]);
  });

  it("is left alone by an outer edge, which takes the window off its half and resizes it", () => {
    snap({ a: "left", c: "right" });
    drag("s", [400, 955], [400, 755]);
    expect([boxes()[0], boxes()[2]]).toEqual([
      [0, 0, 800, 756],
      [800, 0, 800, 956],
    ]);
    expect(useWindowStore.getState().windows[0]!.snapState).toBeUndefined();
  });
});

// Once the animation code has come it stays, so the test that it never comes for is the first one.
describe("a window and the animation code", () => {
  const frame = (id: string) => {
    const el = container.querySelector<HTMLElement>(`[data-window-id="${id}"]`);
    if (!el) throw new Error(`no window ${id}`);
    return el;
  };
  const show = (features: () => ReturnType<typeof motionFeatures>, ...ids: string[]) =>
    act(() =>
      root.render(
        <LazyMotion features={features} strict>
          {ids.map((id) => (
            <Window key={id} windowId={id} minSize={{ width: 100, height: 100 }} isFocused={false}>
              <p>{id}</p>
            </Window>
          ))}
        </LazyMotion>,
      ),
    );

  beforeEach(() => {
    useWindowStore.setState({ windows: [win("a", 1), win("b", 2)], nextZIndex: 3, activeWorkspace: 1 });
  });

  it("shows without that code", () => {
    show(() => new Promise(() => undefined), "a");
    expect(frame("a").style.opacity).toBe("1");
    expect(frame("a").style.transform).toBe("none");
  });

  it("fades in once the code is there, and a window that is open by then stays as it is", async () => {
    let come = () => {};
    const held = new Promise<void>((resolve) => (come = resolve));
    const features = () => held.then(motionFeatures);
    show(features, "a");

    const looks = new Set<string>();
    const look = () => looks.add(`${frame("a").style.opacity} ${frame("a").style.transform}`);
    look();
    const watch = new MutationObserver(look);
    watch.observe(frame("a"), { attributeFilter: ["style"] });
    await act(async () => {
      come();
      await vi.dynamicImportSettled();
    });

    show(features, "a", "b");
    expect(frame("b").style.opacity).toBe("0");
    expect(frame("b").style.transform).toBe("scale(0.95)");
    await vi.waitFor(() => expect(frame("b").style.opacity).toBe("1"), { timeout: 4000 });
    watch.disconnect();
    expect([...looks]).toEqual(["1 none"]);
  });
});
