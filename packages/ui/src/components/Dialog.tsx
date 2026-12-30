import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { isValidElement, useRef, type ReactNode } from "react";
import { cn } from "../cn";

export type DialogChangeDetails = BaseDialog.Root.ChangeEventDetails;

type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean, details: DialogChangeDetails) => void;
  trigger?: ReactNode;
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  disablePointerDismissal?: boolean;
};

const FIELD = "input:not(:disabled), select:not(:disabled), textarea:not(:disabled)";
const BUTTON = "button:not(:disabled)";

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  className,
  disablePointerDismissal,
}: DialogProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next && details.reason === "escape-key" && details.event.defaultPrevented) return;
        onOpenChange?.(next, details);
      }}
      disablePointerDismissal={disablePointerDismissal}
    >
      {trigger &&
        (isValidElement(trigger) ? (
          <BaseDialog.Trigger render={trigger} />
        ) : (
          <BaseDialog.Trigger>{trigger}</BaseDialog.Trigger>
        ))}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="bg-scrim z-scrim fixed inset-0" />
        <BaseDialog.Popup
          ref={popupRef}
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLElement>("[data-autofocus]") ??
            bodyRef.current?.querySelector<HTMLElement>(FIELD) ??
            bodyRef.current?.querySelector<HTMLElement>(BUTTON) ??
            true
          }
          className={cn(
            "z-dialog fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
            "border-outline-variant bg-surface-container-low rounded-window min-w-[320px] overflow-hidden border",
            "flex max-h-[calc(100dvh-16px-2*var(--k-dialog-inset,0px))] max-w-[calc(100vw-16px)] flex-col",
            "shadow-(--k-shadow-dialog)",
            "outline-none",
            className,
          )}
        >
          {title && (
            <div className="border-outline-variant bg-surface-container flex shrink-0 items-center justify-between border-b py-[6px] pr-[6px] pl-[12px]">
              <BaseDialog.Title className="font-ui text-on-surface text-body font-semibold">{title}</BaseDialog.Title>
              <BaseDialog.Close
                aria-label="Close"
                className="font-ui text-on-surface-variant hover:bg-error-container hover:text-on-error-container rounded-item text-body focus-visible:ring-primary focus-visible:bg-surface-container-lowest [@media(hover:none)_and_(pointer:coarse)]:h-target [@media(hover:none)_and_(pointer:coarse)]:w-target flex h-[24px] w-[24px] cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset"
              >
                ×
              </BaseDialog.Close>
            </div>
          )}
          <div
            ref={bodyRef}
            data-dialog-body=""
            className={cn(
              "font-content text-on-surface text-body custom-scrollbar relative min-h-0 flex-1 overflow-y-auto p-3",
              "outline-primary focus-visible:outline-2 focus-visible:-outline-offset-2",
            )}
          >
            {description && (
              <BaseDialog.Description className="text-on-surface-variant mb-3">{description}</BaseDialog.Description>
            )}
            {children}
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
