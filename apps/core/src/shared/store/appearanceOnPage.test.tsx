// @vitest-environment jsdom
import { act, useEffect, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { keepAppearanceOnPage, useAppearanceStore, watchSystemMode } from "./appearanceStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function onPage(): string {
  const { dataset, style } = document.documentElement;
  return `${dataset.osTheme} ${dataset.theme} ${style.getPropertyValue("--accent")}`;
}

/** What each kind of effect last read from the page. */
const read = { effect: "", layoutEffect: "" };

function ReadsInAnEffect() {
  const { theme, mode, accents } = useAppearanceStore();
  useEffect(() => {
    read.effect = onPage();
  }, [theme, mode, accents]);
  return null;
}

function ReadsInALayoutEffect() {
  const { theme, mode, accents } = useAppearanceStore();
  useLayoutEffect(() => {
    read.layoutEffect = onPage();
  }, [theme, mode, accents]);
  return null;
}

let container: HTMLDivElement;
let root: Root;
let stop: () => void;

beforeEach(() => {
  useAppearanceStore.setState(useAppearanceStore.getInitialState());
  stop = keepAppearanceOnPage();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <>
        <ReadsInAnEffect />
        <ReadsInALayoutEffect />
      </>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  stop();
  vi.unstubAllGlobals();
});

const both = (text: string) => ({ effect: text, layoutEffect: text });

it("has the new colours on the page before any component reads them there", () => {
  const { setMode, setTheme, setAccent } = useAppearanceStore.getState();
  expect(read).toEqual(both("apricot light #a04b23"));

  act(() => setMode("dark"));
  expect(read).toEqual(both("apricot dark #f2a97e"));

  act(() => setTheme("classic"));
  expect(read).toEqual(both("classic dark #e06474"));

  act(() => setAccent("cobalt"));
  expect(read).toEqual(both("classic dark #588ae7"));

  act(() => setMode("light"));
  expect(read).toEqual(both("classic light #1f5fd6"));
});

it("has them there too when the device's colour scheme changes", () => {
  const device = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => device);
  act(() => useAppearanceStore.getState().setModePreference("system"));
  const stopWatching = watchSystemMode();

  device.matches = true;
  act(() => void device.dispatchEvent(new Event("change")));
  stopWatching();
  expect(read).toEqual(both("apricot dark #f2a97e"));
});
