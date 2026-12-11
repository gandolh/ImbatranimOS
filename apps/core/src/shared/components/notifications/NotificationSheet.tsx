import type { RefObject } from "react";
import { BottomSheet } from "@imbatranim/ui";
import { NotificationActions, NotificationPanel } from "./NotificationPanel";

type NotificationSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The box the sheet rises in: the screen above the taskbar. */
  layer: RefObject<HTMLElement | null>;
};

/** The notification panel on a phone: a bottom sheet with its own title, Close and scrolling. */
export function NotificationSheet({ open, onOpenChange, layer }: NotificationSheetProps) {
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Notifications"
      actions={<NotificationActions />}
      container={layer}
    >
      <NotificationPanel onClose={() => onOpenChange(false)} sheet />
    </BottomSheet>
  );
}
