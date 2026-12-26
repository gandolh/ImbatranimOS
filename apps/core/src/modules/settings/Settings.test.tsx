// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { ListTodo } from "lucide-react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../lib/axios", () => ({ api: { get: () => new Promise(() => {}) } }));
vi.mock("./AppearanceSettings", () => ({ AppearanceSettings: () => null }));
vi.mock("../auth/LocalScreens", () => ({ LocalPasswordForm: () => null }));
vi.mock("./AboutMachine", () => ({ AboutMachine: () => null }));

import { APP_REGISTRY } from "../../manifest";
import { syncLinuxLaunchers } from "../linux-windows/launchers";
import { Settings } from "./Settings";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const system = { intents: { onIntent: () => () => undefined } } as unknown as SystemHandle;
const marketplaceApp = { ...APP_REGISTRY[0]!, id: "todo", name: "Todo", icon: ListTodo };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // The sections under the list of apps wait until they are scrolled to.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  APP_REGISTRY.push(marketplaceApp);
  syncLinuxLaunchers([
    { id: "firefox", name: "Firefox", comment: "", hasIcon: true },
    { id: "field-notes", name: "Field Notes", comment: "", hasIcon: false },
  ]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <SystemProvider system={system}>
        <Settings />
      </SystemProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  syncLinuxLaunchers([]);
  APP_REGISTRY.splice(APP_REGISTRY.indexOf(marketplaceApp), 1);
  vi.unstubAllGlobals();
});

/** The picture at the start of an app's row: what it is, and how wide it is drawn. */
function icon(app: string) {
  const row = host.querySelector(`[aria-label="Enable ${app}"]`)!.closest("div.flex")!;
  const picture = row.querySelector("img, svg")!;
  return [picture.tagName, picture.getAttribute("width")];
}

it("draws each app's icon in the list as Start does: a tile of its own at 28 px, a line icon at 16 on the tile", () => {
  expect(icon("Terminal")).toEqual(["svg", "28"]);
  expect(icon("Calculator")).toEqual(["svg", "28"]);
  expect(icon("Firefox")).toEqual(["IMG", "28"]);
  expect(icon("Field Notes")).toEqual(["svg", "16"]);
  expect(icon("Todo")).toEqual(["svg", "16"]);
});
