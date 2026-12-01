import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { cn } from "../cn";

type PopupProps = ComponentProps<typeof BasePopover.Popup>;

type PopoverProps = {
  trigger: ReactElement;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  initialFocus?: PopupProps["initialFocus"];
  label?: string;
  className?: string;
};

export function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  side = "top",
  align = "end",
  sideOffset = 6,
  initialFocus,
  label,
  className,
}: PopoverProps) {
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange}>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align} sideOffset={sideOffset} className="z-popover">
          <BasePopover.Popup
            initialFocus={initialFocus}
            aria-label={label}
            className={cn(
              "border-outline-variant bg-surface-container-low rounded-menu overflow-hidden border shadow-(--k-shadow-menu)",
              "outline-none",
              className,
            )}
          >
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
