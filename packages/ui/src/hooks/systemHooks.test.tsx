// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useState } from "react";
import { SystemProvider } from "../systemContext";
import { useUnsavedGuard } from "./systemHooks";
import type { SystemHandle } from "../system";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Guard = () => boolean | Promise<boolean>;

function makeSystem(): { system: SystemHandle; guardRef: { current: Guard | null } } {
  const guardRef: { current: Guard | null } = { current: null };
  const system = {
    window: {
      setTitle: () => undefined,
      onCloseRequest: (g: Guard) => {
        guardRef.current = g;
        return () => {
          guardRef.current = null;
        };
      },
    },
  } as unknown as SystemHandle;
  return { system, guardRef };
}

type HostProps = {
  system: SystemHandle;
  initialDirty: boolean;
  onSave?: () => void | Promise<void>;
  expose?: (setDirty: (v: boolean) => void) => void;
};

function HostInProvider(props: HostProps) {
  return (
    <SystemProvider system={props.system}>
      <HookBody {...props} />
    </SystemProvider>
  );
}
function HookBody({ initialDirty, onSave, expose }: HostProps) {
  const [dirty, setDirty] = useState(initialDirty);
  expose?.(setDirty);
  return <>{useUnsavedGuard(dirty, "notes.txt", onSave)}</>;
}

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
  document.body.innerHTML = "";
});

function clickButton(label: string) {
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
  expect(button, `a "${label}" button should be on screen`).toBeDefined();
  act(() => {
    button!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

describe("useUnsavedGuard", () => {
  it("a clean window closes synchronously with no dialog", () => {
    const { system, guardRef } = makeSystem();
    act(() => root.render(<HostInProvider system={system} initialDirty={false} />));

    expect(guardRef.current).not.toBeNull();
    expect(guardRef.current!()).toBe(true);
    expect(document.body.textContent).not.toContain("unsaved");
  });

  it("Don't Save settles true; Cancel settles false; re-entry joins the same promise", async () => {
    const { system, guardRef } = makeSystem();
    act(() => root.render(<HostInProvider system={system} initialDirty={true} />));

    let verdict: boolean | Promise<boolean>;
    act(() => {
      verdict = guardRef.current!();
    });
    expect(verdict!).toBeInstanceOf(Promise);
    let second: boolean | Promise<boolean>;
    act(() => {
      second = guardRef.current!();
    });
    expect(second!).toBe(verdict!);

    clickButton("Close without saving");
    await expect(verdict!).resolves.toBe(true);

    let again: boolean | Promise<boolean>;
    act(() => {
      again = guardRef.current!();
    });
    expect(again!).not.toBe(verdict!);
    clickButton("Cancel");
    await expect(again!).resolves.toBe(false);
  });

  it("Save-and-close proceeds only when the save actually cleared the dirty flag", async () => {
    const { system, guardRef } = makeSystem();
    let setDirty!: (v: boolean) => void;
    const onSave = async () => {
      setDirty(false);
    };
    act(() =>
      root.render(
        <HostInProvider system={system} initialDirty={true} onSave={onSave} expose={(s) => (setDirty = s)} />,
      ),
    );

    let verdict!: boolean | Promise<boolean>;
    act(() => {
      verdict = guardRef.current!();
    });
    clickButton("Save");
    await act(async () => {});
    await expect(verdict).resolves.toBe(true);
  });

  it("a failed save (dirty persists) aborts the close instead of discarding work", async () => {
    const { system, guardRef } = makeSystem();
    const onSave = async () => {
      throw new Error("disk full");
    };
    act(() => root.render(<HostInProvider system={system} initialDirty={true} onSave={onSave} />));

    let verdict!: boolean | Promise<boolean>;
    act(() => {
      verdict = guardRef.current!();
    });
    clickButton("Save");
    await act(async () => {});
    await expect(verdict).resolves.toBe(false);
  });

  it("unmounting with the question pending settles false so the store never hangs", async () => {
    const { system, guardRef } = makeSystem();
    act(() => root.render(<HostInProvider system={system} initialDirty={true} />));

    let verdict!: boolean | Promise<boolean>;
    act(() => {
      verdict = guardRef.current!();
    });
    act(() => root.unmount());
    await expect(verdict).resolves.toBe(false);
  });
});

describe("useUnsavedGuard and leaving the page", () => {
  /** What the browser reads to decide whether to ask before it leaves. */
  const pageAsks = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("asks only while there are changes: not before, not after saving, not after unmounting", () => {
    const { system } = makeSystem();
    let setDirty!: (v: boolean) => void;
    act(() => root.render(<HostInProvider system={system} initialDirty={false} expose={(s) => (setDirty = s)} />));
    expect(pageAsks()).toBe(false);

    act(() => setDirty(true));
    expect(pageAsks()).toBe(true);

    act(() => setDirty(false));
    expect(pageAsks()).toBe(false);

    act(() => setDirty(true));
    act(() => root.unmount());
    expect(pageAsks()).toBe(false);
  });

  it("keeps asking for one editor when another, saved or unsaved, closes", () => {
    const { system } = makeSystem();
    const windows = (open: { id: string; dirty: boolean }[]) =>
      act(() =>
        root.render(
          <>
            {open.map((w) => (
              <HostInProvider key={w.id} system={system} initialDirty={w.dirty} />
            ))}
          </>,
        ),
      );
    const saved = { id: "saved", dirty: false };
    const unsaved = { id: "unsaved", dirty: true };
    const other = { id: "other", dirty: true };

    windows([saved, unsaved]);
    expect(pageAsks()).toBe(true);
    windows([unsaved]);
    expect(pageAsks()).toBe(true);

    windows([unsaved, other]);
    windows([other]);
    expect(pageAsks()).toBe(true);
    windows([saved]);
    expect(pageAsks()).toBe(false);
  });
});

describe("useUnsavedGuard and the window's unsaved mark", () => {
  function withMark() {
    const made = makeSystem();
    const marks: boolean[] = [];
    made.system.window.setUnsaved = (value) => marks.push(value);
    return { ...made, last: () => marks.at(-1) ?? false };
  }

  it("marks the window while there are changes, and takes the mark off after a save and when the editor goes", () => {
    const { system, last } = withMark();
    let setDirty!: (v: boolean) => void;
    act(() => root.render(<HostInProvider system={system} initialDirty={false} expose={(s) => (setDirty = s)} />));
    expect(last()).toBe(false);

    act(() => setDirty(true));
    expect(last()).toBe(true);
    act(() => setDirty(false));
    expect(last()).toBe(false);

    act(() => setDirty(true));
    act(() => root.render(<></>));
    expect(last()).toBe(false);
  });

  it("works on a desktop whose handle has no such call: the question and the title's dot are there", async () => {
    const { system, guardRef } = makeSystem();
    const titles: string[] = [];
    system.window.setTitle = (title) => titles.push(title);
    expect(system.window.setUnsaved).toBeUndefined();
    act(() => root.render(<HostInProvider system={system} initialDirty={true} />));

    expect(titles.at(-1)).toBe("notes.txt •");
    let verdict!: boolean | Promise<boolean>;
    act(() => {
      verdict = guardRef.current!();
    });
    clickButton("Close without saving");
    await expect(verdict).resolves.toBe(true);
  });
});
