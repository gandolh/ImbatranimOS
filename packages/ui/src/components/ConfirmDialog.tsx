import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../cn";
import { Button } from "./Button";

export type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

type ConfirmDialogProps = ConfirmOptions & {
  open: boolean;
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
  pendingLabel?: string;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  pendingLabel = "Working…",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const run = () => {
    if (pending) return;
    const result = onConfirm();
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setPending(true);
      void (result as Promise<unknown>).then(
        () => setPending(false),
        () => setPending(false),
      );
    }
  };

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="bg-scrim z-scrim fixed inset-0" />
        <AlertDialog.Popup
          initialFocus={cancelRef}
          className={cn(
            "z-dialog fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
            "border-outline-variant bg-surface-container-low rounded-window min-w-[320px] overflow-hidden border",
            "flex max-h-[calc(100dvh-16px-2*var(--k-dialog-inset,0px))] max-w-[calc(100vw-16px)] flex-col",
            "shadow-(--k-shadow-dialog)",
            "outline-none",
          )}
        >
          <div className="border-outline-variant bg-surface-container flex shrink-0 items-center justify-between border-b py-[6px] pr-[6px] pl-[12px]">
            <AlertDialog.Title className="font-ui text-on-surface text-body font-semibold wrap-anywhere">
              {title}
            </AlertDialog.Title>
            <AlertDialog.Close
              aria-label="Close"
              disabled={pending}
              className="font-ui text-on-surface-variant hover:bg-error-container hover:text-on-error-container rounded-item text-body focus-visible:ring-primary focus-visible:bg-surface-container-lowest flex h-[24px] w-[24px] shrink-0 cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset"
            >
              ×
            </AlertDialog.Close>
          </div>
          <AlertDialog.Description
            render={<div />}
            className="font-content text-on-surface text-body custom-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4 wrap-anywhere"
          >
            {message}
          </AlertDialog.Description>
          <div className="font-content text-on-surface text-body shrink-0 px-3 pb-3">
            <div className="flex justify-end gap-2">
              <Button ref={cancelRef} variant="default" size="sm" disabled={pending} onClick={onCancel}>
                {cancelLabel}
              </Button>
              <Button variant={destructive ? "destructive" : "primary"} size="sm" disabled={pending} onClick={run}>
                {pending ? pendingLabel : confirmLabel}
              </Button>
            </div>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

type ConfirmState = ConfirmOptions & { open: boolean };

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirm(): {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  confirmDialog: ReactNode;
} {
  const [state, setState] = useState<ConfirmState>({
    open: false,
    title: "",
    message: "",
  });
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current?.(false);
      resolverRef.current = resolve;
      setState({ ...opts, open: true });
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setState((prev) => ({ ...prev, open: false }));
  }, []);

  useEffect(() => {
    return () => {
      resolverRef.current?.(false);
      resolverRef.current = null;
    };
  }, []);

  const confirmDialog: ReactNode = (
    <ConfirmDialog
      open={state.open}
      title={state.title}
      message={state.message}
      confirmLabel={state.confirmLabel}
      cancelLabel={state.cancelLabel}
      destructive={state.destructive}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );

  return { confirm, confirmDialog };
}
