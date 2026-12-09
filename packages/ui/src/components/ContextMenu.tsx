import { useCallback, useEffect, useMemo, useRef, type ReactNode, type RefCallback } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "../cn";

export type ContextMenuItem =
  | {
      type?: "item";
      label: string;
      icon?: ReactNode;
      /** Not called on a row with a `submenu`: choosing that row opens the submenu. */
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
      checked?: boolean;
      closeOnClick?: boolean;
      /** Rows shown beside this one, opened by hovering it, ArrowRight or a tap. */
      submenu?: ContextMenuItem[];
    }
  | { type: "separator" }
  | { type: "custom"; key: string; children: ReactNode };

type ContextMenuProps = {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  label?: string;
};

type PopupRef = RefCallback<HTMLDivElement>;
type FinalFocus = () => boolean;

const POPUP_CLASS = cn(
  "border-outline-variant bg-surface-container-low rounded-menu min-w-40 border px-(--k-list-inset) py-1",
  "max-h-(--available-height) overflow-y-auto",
  "shadow-(--k-shadow-popup) outline-none",
);

function rowClass(item: { disabled?: boolean; danger?: boolean }): string {
  return cn(
    "font-ui rounded-item flex w-full cursor-default items-center gap-2 px-3 py-1 text-left text-control outline-none select-none",
    "max-[600px]:min-h-target [@media(hover:none)_and_(pointer:coarse)]:min-h-target",
    item.disabled
      ? "text-on-surface-variant/50"
      : item.danger
        ? "text-error data-[highlighted]:bg-error data-[highlighted]:text-on-error"
        : "text-on-surface data-[highlighted]:bg-primary-container data-[highlighted]:text-on-primary-container data-[popup-open]:bg-primary-container data-[popup-open]:text-on-primary-container",
  );
}

const keepNativeMenuAway = (e: React.MouseEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

function Rows({
  items,
  popupRef,
  finalFocus,
}: {
  items: ContextMenuItem[];
  popupRef: PopupRef;
  finalFocus: FinalFocus;
}) {
  return items.map((item, i) => {
    if (item.type === "separator") {
      return <Menu.Separator key={i} className="border-outline-variant/50 my-1 border-t" />;
    }
    if (item.type === "custom") {
      return <div key={item.key}>{item.children}</div>;
    }
    const itemClass = rowClass(item);
    if (item.submenu) {
      return (
        <Menu.SubmenuRoot key={i}>
          <Menu.SubmenuTrigger disabled={item.disabled} className={itemClass}>
            {item.icon && <span className="flex w-3.5 shrink-0 justify-center">{item.icon}</span>}
            <span className="flex-1">{item.label}</span>
            <ChevronRight aria-hidden size={12} className="shrink-0" />
          </Menu.SubmenuTrigger>
          <Menu.Portal>
            <Menu.Positioner alignOffset={-4} collisionPadding={8} className="z-menu outline-none">
              <Menu.Popup
                ref={popupRef}
                finalFocus={finalFocus}
                onContextMenu={keepNativeMenuAway}
                className={POPUP_CLASS}
              >
                <Rows items={item.submenu} popupRef={popupRef} finalFocus={finalFocus} />
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.SubmenuRoot>
      );
    }
    if (item.checked !== undefined) {
      return (
        <Menu.CheckboxItem
          key={i}
          checked={item.checked}
          disabled={item.disabled}
          closeOnClick={item.closeOnClick}
          onClick={() => !item.disabled && item.onSelect()}
          className={itemClass}
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
            {item.checked && <Check size={12} strokeWidth={2.5} />}
          </span>
          <span className="flex-1">{item.label}</span>
        </Menu.CheckboxItem>
      );
    }
    return (
      <Menu.Item
        key={i}
        disabled={item.disabled}
        closeOnClick={item.closeOnClick}
        onClick={() => !item.disabled && item.onSelect()}
        className={itemClass}
      >
        {item.icon && <span className="flex w-3.5 shrink-0 justify-center">{item.icon}</span>}
        <span className="flex-1">{item.label}</span>
      </Menu.Item>
    );
  });
}

export function ContextMenu({ x, y, items, onClose, label = "Context menu" }: ContextMenuProps) {
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => ({ x, y, top: y, left: x, bottom: y, right: x, width: 0, height: 0 }) as DOMRect,
    }),
    [x, y],
  );

  const popups = useRef(new Set<HTMLDivElement>());
  const trackPopup = useCallback<PopupRef>((el) => {
    if (!el) return;
    popups.current.add(el);
    return () => {
      popups.current.delete(el);
    };
  }, []);

  const opener = useRef<Element | null>(typeof document === "undefined" ? null : document.activeElement);
  const inPopup = useCallback((el: Element) => [...popups.current].some((p) => p.contains(el)), []);
  const giveFocusBack = useCallback<FinalFocus>(() => {
    const from = opener.current;
    setTimeout(() => {
      const active = document.activeElement;
      const free = !active || active === document.body || inPopup(active);
      if (free && from instanceof HTMLElement && from.isConnected) from.focus();
    });
    return false;
  }, [inPopup]);
  const submenuFocus = useCallback<FinalFocus>(() => {
    const active = document.activeElement;
    return active !== null && inPopup(active);
  }, [inPopup]);

  useEffect(() => {
    const onScroll = (e: Event) => {
      const target = e.target;
      if (target instanceof Node && [...popups.current].some((p) => p.contains(target))) return;
      onClose();
    };
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [onClose]);

  return (
    <Menu.Root open onOpenChange={(next) => !next && onClose()} modal={false}>
      <Menu.Portal>
        <Menu.Positioner anchor={anchor} side="bottom" align="start" sideOffset={2} className="z-menu outline-none">
          <Menu.Popup
            ref={trackPopup}
            aria-label={label}
            finalFocus={giveFocusBack}
            onContextMenu={keepNativeMenuAway}
            className={POPUP_CLASS}
          >
            <Rows items={items} popupRef={trackPopup} finalFocus={submenuFocus} />
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
