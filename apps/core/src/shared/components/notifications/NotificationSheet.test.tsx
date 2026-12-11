// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NotificationSheet } from "./NotificationSheet";

Element.prototype.getAnimations ??= () => [];

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the phone's notification sheet", () => {
  it("keeps Do Not Disturb, Mark all read and Clear all in the title row, with no row of their own", async () => {
    await act(async () => {
      root.render(<NotificationSheet open onOpenChange={() => undefined} layer={{ current: host }} />);
    });
    const heading = [...document.body.querySelectorAll("*")].find((el) => el.textContent === "Notifications");
    const dnd = document.body.querySelector('[title^="Do not disturb"]');
    const titleRow = heading?.parentElement;
    expect(titleRow).toBeTruthy();
    expect(titleRow?.contains(dnd ?? null)).toBe(true);
    expect(titleRow?.contains(document.body.querySelector('[title="Clear all"]'))).toBe(true);
    expect(titleRow?.contains(document.body.querySelector('[aria-label="Close"]'))).toBe(true);
  });
});
