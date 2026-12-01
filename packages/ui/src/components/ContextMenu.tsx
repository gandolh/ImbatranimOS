import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import { cn } from "../cn";

export type ContextMenuItem =
  | {
      type?: "item";
      label: string;
      icon?: ReactNode;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
      checked?: boolean;
      closeOnClick?: boolean;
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

export function ContextMenu({ x, y, items, onClose, label = "Context menu" }: ContextMenuProps) {
  const anchor = useMemo(
    () => ({
      getBoundingClientRect: () => ({ x, y, top: y, left: x, bottom: y, right: x, width: 0, height: 0 }) as DOMRect,
    }),
    [x, y],
  );

  const popupRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && popupRef.current?.contains(e.target)) return;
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
            ref={popupRef}
            aria-label={label}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className={cn(
              "border-outline-variant bg-surface-container-low rounded-menu min-w-40 border px-(--k-list-inset) py-1",
              "max-h-(--available-height) overflow-y-auto",
              "shadow-(--k-shadow-popup) outline-none",
            )}
          >
            {items.map((item, i) => {
              if (item.type === "separator") {
                return <Menu.Separator key={i} className="border-outline-variant/50 my-1 border-t" />;
              }
              if (item.type === "custom") {
                return <div key={item.key}>{item.children}</div>;
              }
              const isCheckbox = item.checked !== undefined;
              const itemClass = cn(
                "font-ui rounded-item flex w-full cursor-default items-center gap-2 px-3 py-1 text-left text-control outline-none select-none",
                "max-[600px]:min-h-target",
                item.disabled
                  ? "text-on-surface-variant/50"
                  : item.danger
                    ? "text-error data-[highlighted]:bg-error data-[highlighted]:text-on-error"
                    : "text-on-surface data-[highlighted]:bg-primary-container data-[highlighted]:text-on-primary-container",
              );
              if (isCheckbox) {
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
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
