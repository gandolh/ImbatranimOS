import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { FileConflictDialog } from "../components/FileConflictDialog";

export type FileConflictChoice = "overwrite" | "reload" | "cancel";

export type FileConflict = {
  dialog: ReactNode;
  ask: (name: string) => Promise<FileConflictChoice>;
};

export function useFileConflict(): FileConflict {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const resolverRef = useRef<((choice: FileConflictChoice) => void) | null>(null);

  const answer = useCallback((choice: FileConflictChoice) => {
    resolverRef.current?.(choice);
    resolverRef.current = null;
    setOpen(false);
  }, []);

  const ask = useCallback((next: string) => {
    resolverRef.current?.("cancel");
    setName(next);
    setOpen(true);
    return new Promise<FileConflictChoice>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  useEffect(
    () => () => {
      resolverRef.current?.("cancel");
      resolverRef.current = null;
    },
    [],
  );

  const dialog = (
    <FileConflictDialog
      open={open}
      name={name}
      onOverwrite={() => answer("overwrite")}
      onReload={() => answer("reload")}
      onCancel={() => answer("cancel")}
    />
  );
  return { dialog, ask };
}
