// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Tab, Tabs, TabsList, TabsPanel } from "./Tabs";
import { Toggle, ToggleGroup } from "./Toggle";
import { Button } from "./Button";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const tick = () => new Promise((r) => setTimeout(r, 20));
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);
const TOUCH = "[@media(hover:none)_and_(pointer:coarse)]:";
const key = (el: Element, k: string) =>
  act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    await tick();
  });
const click = (el: Element) =>
  act(async () => {
    (el as HTMLElement).click();
    await tick();
  });

function Days({ keepOne = false }: { keepOne?: boolean }) {
  const [value, setValue] = useState<string[]>(["1"]);
  return (
    <ToggleGroup multiple aria-label="Days" value={value} onValueChange={setValue} keepOne={keepOne}>
      {["0", "1", "2"].map((d) => (
        <Toggle key={d} value={d} aria-label={`Day ${d}`}>
          {d}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

const pressed = () =>
  [...container.querySelectorAll("button")]
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);

describe("Toggle and ToggleGroup (kit)", () => {
  it("lets a multiple group press several at once", async () => {
    act(() => root.render(<Days />));
    const buttons = [...container.querySelectorAll("button")];
    await click(buttons[0]);
    await click(buttons[2]);
    expect(pressed()).toEqual(["0", "1", "2"]);
    await click(buttons[1]);
    expect(pressed()).toEqual(["0", "2"]);
  });

  it("keepOne drops the change that would empty the group", async () => {
    act(() => root.render(<Days keepOne />));
    const buttons = [...container.querySelectorAll("button")];
    await click(buttons[1]);
    expect(pressed()).toEqual(["1"]);
  });

  it("moves focus with the arrow keys without pressing anything", async () => {
    act(() => root.render(<Days />));
    const buttons = [...container.querySelectorAll("button")];
    act(() => buttons[1].focus());
    await key(buttons[1], "ArrowRight");
    expect(document.activeElement).toBe(buttons[2]);
    expect(pressed()).toEqual(["1"]);
  });

  it("a Toggle takes a 44 px floor both ways on a touch-only screen, over the app's own size", () => {
    act(() =>
      root.render(
        <>
          <Toggle aria-label="Monday" className="h-6 w-6 border">
            M
          </Toggle>
          <Toggle aria-label="Wrap" className={({ pressed }) => (pressed ? "h-5 px-1" : "h-5 px-2")}>
            wrap
          </Toggle>
        </>,
      ),
    );
    const [day, wrap] = [...container.querySelectorAll("button")].map(classes);
    expect(day).toEqual(expect.arrayContaining(["h-6", "w-6", `${TOUCH}min-h-target`, `${TOUCH}min-w-target`]));
    expect(wrap).toEqual(expect.arrayContaining(["h-5", "px-2", `${TOUCH}min-h-target`, `${TOUCH}min-w-target`]));
    expect([...day, ...wrap].filter((c) => /^min-[hw]-target$/.test(c))).toEqual([]);
  });

  it("a Toggle drawn as a kit Button takes the Button's sizes: a text key keeps its width", () => {
    act(() =>
      root.render(
        <Toggle aria-label="Ctrl" render={<Button className="min-w-0 flex-1" />}>
          Ctrl
        </Toggle>,
      ),
    );
    const key = classes(container.querySelector("button") as Element);
    expect(key).toContain(`${TOUCH}min-h-target`);
    expect(key).not.toContain(`${TOUCH}min-w-target`);
  });

  it("a lone Toggle is controlled by pressed", async () => {
    function One() {
      const [on, setOn] = useState(false);
      return (
        <Toggle pressed={on} onPressedChange={setOn}>
          wrap
        </Toggle>
      );
    }
    act(() => root.render(<One />));
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-pressed")).toBe("false");
    await click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Tabs (kit)", () => {
  function Demo() {
    const [v, setV] = useState("a");
    return (
      <Tabs value={v} onValueChange={(next) => setV(next as string)}>
        <TabsList>
          <Tab value="a">A</Tab>
          <Tab value="b">B</Tab>
          <Tab value="c">C</Tab>
        </TabsList>
        <TabsPanel value="a">panel a</TabsPanel>
        <TabsPanel value="b">panel b</TabsPanel>
        <TabsPanel value="c">panel c</TabsPanel>
      </Tabs>
    );
  }

  it("a tab is at least 44 px tall on a touch-only screen and keeps its mouse height elsewhere", () => {
    act(() =>
      root.render(
        <Tabs defaultValue="a">
          <TabsList>
            <Tab value="a" className="px-2 py-1">
              A
            </Tab>
            <Tab value="b" className={({ active }) => (active ? "py-1 font-bold" : "py-1")}>
              B
            </Tab>
          </TabsList>
        </Tabs>,
      ),
    );
    for (const tab of container.querySelectorAll('[role="tab"]')) {
      expect(classes(tab)).toEqual(expect.arrayContaining(["py-1", `${TOUCH}min-h-target`]));
      expect(classes(tab).filter((c) => c === "min-h-target")).toEqual([]);
    }
  });

  it("chooses a tab with the arrow keys and shows only its panel", async () => {
    act(() => root.render(<Demo />));
    const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(container.textContent).toContain("panel a");
    expect(container.textContent).not.toContain("panel b");
    act(() => tabs[0].focus());
    await key(tabs[0], "ArrowRight");
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(container.textContent).toContain("panel b");
    expect(container.textContent).not.toContain("panel a");
    await key(tabs[1], "ArrowRight");
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
  });
});
