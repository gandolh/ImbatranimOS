// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Alarm, WorldClock } from "../types";
import { Alarms } from "./Alarms";
import { ClockTab } from "./ClockTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

const removed = vi.hoisted(() => [] as number[]);
const TOUCH_ONLY = "[@media(hover:none)_and_(pointer:coarse)]";

vi.mock("../queries/clockQueries", () => {
  const mutation = (onMutate?: (v: number) => void) => ({ mutate: (v: number) => onMutate?.(v), isPending: false });
  const clocks: WorldClock[] = [{ id: 7, label: "Tokyo", timeZone: "Asia/Tokyo" } as WorldClock];
  const alarms: Alarm[] = [
    { id: 9, time: "07:30", label: "", days: "0000000", enabled: true, snoozedUntil: null, lastFiredAt: null } as Alarm,
  ];
  return {
    useWorldClocksQuery: () => ({ data: clocks, isPending: false, isError: false }),
    useAlarmsQuery: () => ({ data: alarms, isPending: false, isError: false }),
    useCreateWorldClockMutation: () => mutation(),
    useDeleteWorldClockMutation: () => mutation((id) => removed.push(id)),
    useCreateAlarmMutation: () => mutation(),
    useDeleteAlarmMutation: () => mutation((id) => removed.push(id)),
    usePatchAlarmMutation: () => mutation(),
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  removed.length = 0;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function button(label: string): HTMLButtonElement {
  const found = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!found) throw new Error(`no ${label} button`);
  return found;
}

// jsdom evaluates no media query, so these check the touch-only variant is on each Remove; the walk by touch at
// 390x844 and 768x1024 measures them and removes a city and an alarm with a tap.
describe("Clock's Remove buttons on a touch-only screen", () => {
  it.each([
    ["a world clock", () => <ClockTab />, "Remove Tokyo", 7],
    ["an alarm", () => <Alarms />, "Remove the 07:30 alarm", 9],
  ])("show %s's Remove at rest, 44 px, and remove it", (_what, render, label, id) => {
    act(() => root.render(render()));
    const remove = button(label);
    expect(remove.className).toContain(`${TOUCH_ONLY}:opacity-100`);
    expect(remove.className).toContain(`${TOUCH_ONLY}:size-target`);
    act(() => remove.click());
    expect(removed).toEqual([id]);
  });
});
