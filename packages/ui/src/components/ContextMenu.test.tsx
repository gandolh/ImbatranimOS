// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { PromptDialog } from "./PromptDialog";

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
  document.body.innerHTML = "";
});

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
};

const render = (items: ContextMenuItem[], onClose = () => {}) =>
  act(() => root.render(<ContextMenu x={40} y={40} items={items} onClose={onClose} label="Test menu" />));

describe("ContextMenu (kit)", () => {
  it("renders role=menu with menuitem children and the accessible name", () => {
    render([
      { label: "Open", onSelect: () => {} },
      { label: "Delete", onSelect: () => {}, danger: true },
    ]);
    const menu = document.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();
    expect(menu!.getAttribute("aria-label")).toBe("Test menu");
    const items = document.querySelectorAll('[role="menuitem"]');
    expect(items).toHaveLength(2);
    expect([...items].map((i) => i.textContent)).toEqual(["Open", "Delete"]);
  });

  it("a separator renders role=separator", () => {
    render([{ label: "A", onSelect: () => {} }, { type: "separator" }, { label: "B", onSelect: () => {} }]);
    expect(document.querySelector('[role="separator"]')).not.toBeNull();
  });

  it("a disabled item carries aria-disabled and does not fire", () => {
    const onSelect = vi.fn();
    render([{ label: "Paste", onSelect, disabled: true }]);
    const item = document.querySelector('[role="menuitem"]')!;
    expect(item.getAttribute("aria-disabled")).toBe("true");
    act(() => {
      item.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("checked renders a menuitemcheckbox with aria-checked", () => {
    render([
      { label: "Clock widget", onSelect: () => {}, checked: true },
      { label: "Notes widget", onSelect: () => {}, checked: false },
    ]);
    const boxes = document.querySelectorAll('[role="menuitemcheckbox"]');
    expect(boxes).toHaveLength(2);
    expect(boxes[0].getAttribute("aria-checked")).toBe("true");
    expect(boxes[1].getAttribute("aria-checked")).toBe("false");
  });

  it("activating a checkbox item fires onSelect (the desktop widget toggle)", () => {
    const onSelect = vi.fn();
    render([{ label: "Clock widget", onSelect, checked: false }]);
    const box = document.querySelector('[role="menuitemcheckbox"]')!;
    act(() => {
      box.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("a custom row renders its children verbatim", () => {
    render([
      { type: "custom", key: "grid", children: <div data-testid="workspace-grid">1234</div> },
      { label: "Close", onSelect: () => {}, danger: true },
    ]);
    expect(document.querySelector('[data-testid="workspace-grid"]')?.textContent).toBe("1234");
  });

  it("activating an item fires onSelect", () => {
    const onSelect = vi.fn();
    render([{ label: "Open", onSelect }]);
    const item = document.querySelector('[role="menuitem"]')!;
    act(() => {
      item.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("every row is a 44 px target under 600 px and compact above it", () => {
    render([
      { label: "Open", onSelect: () => {} },
      { label: "Paste", onSelect: () => {}, disabled: true },
      { label: "Clock widget", onSelect: () => {}, checked: true },
      { label: "Delete", onSelect: () => {}, danger: true },
    ]);
    const rows = document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]');
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      const classes = (row.getAttribute("class") ?? "").split(/\s+/);
      expect(classes).toContain("max-[600px]:min-h-target");
      expect(classes).toContain("[@media(hover:none)_and_(pointer:coarse)]:min-h-target");
      expect(classes).toContain("py-1");
      expect(classes.filter((c) => /^(h|min-h)-/.test(c))).toEqual([]);
    }
  });

  it("any scroll closes the menu", () => {
    const onClose = vi.fn();
    render([{ label: "Open", onSelect: () => {} }], onClose);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("a popup scrolls inside the space left, and rows keep their 44 px floor", () => {
    render([{ label: "A", onSelect: () => {} }]);
    const popup = document.querySelector('[role="menu"]')!;
    expect(popup.className).toContain("max-h-(--available-height)");
    expect(popup.className).toContain("overflow-y-auto");
    expect(document.querySelector('[role="menuitem"]')!.className).toContain("max-[600px]:min-h-target");
  });

  it("closeOnClick false keeps the menu open after the row is chosen; the default closes it", () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(
      [
        { label: "Stay", onSelect, closeOnClick: false },
        { label: "Go", onSelect: () => {} },
      ],
      onClose,
    );
    const rows = document.querySelectorAll<HTMLElement>('[role="menuitem"]');
    act(() => rows[0].click());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    act(() => rows[1].click());
    expect(onClose).toHaveBeenCalled();
  });

  it("a scroll inside the popup keeps it open; a scroll elsewhere closes it", () => {
    const onClose = vi.fn();
    render([{ label: "A", onSelect: () => {} }], onClose);
    const popup = document.querySelector('[role="menu"]') as HTMLElement;
    act(() => {
      popup.dispatchEvent(new Event("scroll"));
    });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      document.body.dispatchEvent(new Event("scroll"));
    });
    expect(onClose).toHaveBeenCalled();
  });

  describe("a row with a submenu", () => {
    const rows = (onPick = () => {}): ContextMenuItem[] => [
      { label: "Open", onSelect: () => {} },
      {
        label: "New",
        onSelect: () => {},
        submenu: [
          { label: "Folder…", onSelect: onPick },
          { type: "separator" },
          { label: "Text document", onSelect: () => {} },
        ],
      },
    ];
    const trigger = () =>
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent === "New")!;
    const menus = () => document.querySelectorAll('[role="menu"]');
    const submenuRows = () => [...menus()].at(-1)!.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const settle = () => act(async () => new Promise((r) => setTimeout(r, 150)));

    it("is drawn as a menu item that says it opens a menu, with its rows closed", () => {
      render(rows());
      expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
      expect(trigger().getAttribute("aria-expanded")).toBe("false");
      expect(menus()).toHaveLength(1);
    });

    it("opens when the pointer rests on it, and the menu it is in stays open", async () => {
      const onClose = vi.fn();
      render(rows(), onClose);
      act(() => {
        trigger().dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
        trigger().dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        trigger().dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
        trigger().dispatchEvent(new MouseEvent("mouseenter"));
        trigger().dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      });
      await settle();
      expect(menus()).toHaveLength(2);
      expect([...submenuRows()].map((r) => r.textContent)).toEqual(["Folder…", "Text document"]);
      expect(onClose).not.toHaveBeenCalled();
    });

    it("opens on ArrowRight from the highlighted row, and the menu it is in stays open", async () => {
      const onClose = vi.fn();
      render(rows(), onClose);
      act(() => trigger().focus());
      act(() => {
        trigger().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      });
      await settle();
      expect(menus()).toHaveLength(2);
      expect(trigger().getAttribute("aria-expanded")).toBe("true");
      expect(onClose).not.toHaveBeenCalled();
    });

    it("opens on a tap, and a row in it fires and closes the whole menu", async () => {
      const onPick = vi.fn();
      const onClose = vi.fn();
      act(() => root.render(<ContextMenu x={40} y={40} items={rows(onPick)} onClose={onClose} label="Test menu" />));
      act(() => {
        trigger().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        trigger().dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        trigger().dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }));
        trigger().dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        trigger().dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
      await settle();
      expect(menus()).toHaveLength(2);
      act(() => submenuRows()[0].click());
      expect(onPick).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalled();
    });

    it("keeps the 44 px rows and scrolls inside its own popup without closing", async () => {
      const onClose = vi.fn();
      act(() => root.render(<ContextMenu x={40} y={40} items={rows()} onClose={onClose} label="Test menu" />));
      act(() => trigger().focus());
      act(() => {
        trigger().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      });
      await settle();
      const popup = [...menus()].at(-1) as HTMLElement;
      expect(popup.className).toContain("max-h-(--available-height)");
      expect(popup.className).toContain("overflow-y-auto");
      for (const row of submenuRows()) expect(row.className).toContain("max-[600px]:min-h-target");
      expect(trigger().className).toContain("max-[600px]:min-h-target");
      act(() => {
        popup.dispatchEvent(new Event("scroll"));
      });
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it("a row that opens a dialog leaves focus in the dialog's field, not on what the menu opened from", async () => {
    const desktop = document.createElement("button");
    desktop.textContent = "Desktop";
    document.body.appendChild(desktop);
    desktop.focus();

    function Host() {
      const [menuOpen, setMenuOpen] = useState(true);
      const [promptOpen, setPromptOpen] = useState(false);
      const [value, setValue] = useState("notes.txt");
      return (
        <>
          {menuOpen && (
            <ContextMenu
              x={40}
              y={40}
              label="Test menu"
              onClose={() => setMenuOpen(false)}
              items={[{ label: "Rename", onSelect: () => setPromptOpen(true) }]}
            />
          )}
          <PromptDialog
            open={promptOpen}
            title="Rename"
            value={value}
            onValueChange={setValue}
            onConfirm={() => {}}
            onCancel={() => setPromptOpen(false)}
          />
        </>
      );
    }

    act(() => root.render(<Host />));
    await settle();
    act(() => (document.querySelector('[role="menuitem"]') as HTMLElement).click());
    await settle();

    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('[role="dialog"] input'));
  });

  it.each([
    ["a row is chosen", () => (document.querySelector('[role="menuitem"]') as HTMLElement).click()],
    [
      "Escape is pressed",
      () =>
        document
          .querySelector('[role="menu"]')
          ?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
    ],
  ])("when %s and nothing else takes focus, it goes back to what the menu opened from", async (_, close) => {
    const desktop = document.createElement("button");
    desktop.textContent = "Desktop";
    document.body.appendChild(desktop);
    desktop.focus();

    function Host() {
      const [menuOpen, setMenuOpen] = useState(true);
      return menuOpen ? (
        <ContextMenu
          x={40}
          y={40}
          label="Test menu"
          onClose={() => setMenuOpen(false)}
          items={[{ label: "Refresh", onSelect: () => {} }]}
        />
      ) : null;
    }

    act(() => root.render(<Host />));
    await settle();
    act(close);
    await settle();

    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(desktop);
  });
});
