import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Input } from "./Input";

export type PromptOptions = {
  title: string;
  message?: string;
  placeholder?: string;
  initialValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** The part of the value selected when the field takes focus, as for a file name without its extension. */
  select?: { start: number; end: number };
};

type PromptDialogProps = Omit<PromptOptions, "initialValue"> & {
  open: boolean;
  value: string;
  onValueChange: (value: string) => void;
  onConfirm: (value: string) => void;
  onCancel: () => void;
};

export function PromptDialog({
  open,
  value,
  onValueChange,
  title,
  message,
  placeholder,
  confirmLabel = "OK",
  cancelLabel = "Cancel",
  select,
  onConfirm,
  onCancel,
}: PromptDialogProps) {
  const trimmed = value.trim();
  const selected = useRef(false);
  useEffect(() => {
    if (!open) selected.current = false;
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()} title={title} disablePointerDismissal>
      {message && <p className="text-on-surface mb-4">{message}</p>}
      <Input
        autoFocus
        value={value}
        placeholder={placeholder}
        onChange={(e) => onValueChange(e.target.value)}
        onFocus={(e) => {
          if (!select || selected.current) return;
          selected.current = true;
          e.currentTarget.setSelectionRange(select.start, select.end);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && trimmed) onConfirm(trimmed);
        }}
        className="mb-4"
      />
      <div className="flex justify-end gap-2">
        <Button variant="default" size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="primary" size="sm" disabled={!trimmed} onClick={() => onConfirm(trimmed)}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

type PromptState = PromptOptions & { open: boolean; value: string };

// eslint-disable-next-line react-refresh/only-export-components
export function usePrompt(): {
  prompt: (opts: PromptOptions) => Promise<string | null>;
  promptDialog: ReactNode;
} {
  const [state, setState] = useState<PromptState>({
    open: false,
    title: "",
    value: "",
  });
  const resolverRef = useRef<((value: string | null) => void) | null>(null);

  const prompt = useCallback((opts: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      resolverRef.current?.(null);
      resolverRef.current = resolve;
      setState({ ...opts, open: true, value: opts.initialValue ?? "" });
    });
  }, []);

  const settle = useCallback((value: string | null) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setState((prev) => ({ ...prev, open: false }));
  }, []);

  useEffect(() => {
    return () => {
      resolverRef.current?.(null);
      resolverRef.current = null;
    };
  }, []);

  const promptDialog: ReactNode = (
    <PromptDialog
      open={state.open}
      value={state.value}
      onValueChange={(value) => setState((prev) => ({ ...prev, value }))}
      title={state.title}
      message={state.message}
      placeholder={state.placeholder}
      confirmLabel={state.confirmLabel}
      cancelLabel={state.cancelLabel}
      select={state.select}
      onConfirm={(value) => settle(value)}
      onCancel={() => settle(null)}
    />
  );

  return { prompt, promptDialog };
}
