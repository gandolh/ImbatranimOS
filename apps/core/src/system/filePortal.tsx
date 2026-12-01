import { create } from "zustand";
import { Dialog } from "@imbatranim/ui";
import type { FileChoice } from "@imbatranim/ui";
import { lazyPart } from "../shared/components/lazyPart";

const FilePicker = lazyPart("The file dialog", () =>
  import("../shared/components/files/FilePicker").then((m) => m.FilePicker),
);

type PickRequest = {
  id: number;
  mode: "open" | "save" | "directory";
  title: string;
  extensions?: string[];
  suggestedName?: string;
  /** The folder to open in (or a file in it); FilePicker checks it can be reached. */
  startIn?: FileChoice;
  resolve: (choice: FileChoice | null) => void;
};

type PortalStore = {
  queue: PickRequest[];
  push: (req: PickRequest) => void;
  /** Resolve the front request and show the next one. */
  settle: (choice: FileChoice | null) => void;
};

const usePortalStore = create<PortalStore>((set, get) => ({
  queue: [],
  push: (req) => set((s) => ({ queue: [...s.queue, req] })),
  settle: (choice) => {
    const [head, ...rest] = get().queue;
    set({ queue: rest });
    head?.resolve(choice);
  },
}));

let nextId = 1;

// eslint-disable-next-line react-refresh/only-export-components
export function requestPick(req: Omit<PickRequest, "id" | "resolve">): Promise<FileChoice | null> {
  return new Promise<FileChoice | null>((resolve) => {
    usePortalStore.getState().push({ ...req, id: nextId++, resolve });
  });
}

/** Mounted once at the desktop root; renders the front of the queue. */
export function FilePortalHost() {
  const head = usePortalStore((s) => s.queue[0]);
  const settle = usePortalStore((s) => s.settle);
  if (!head) return null;
  return (
    <Dialog
      key={head.id}
      open
      onOpenChange={(open) => {
        if (!open) settle(null);
      }}
      title={head.title}
    >
      <FilePicker
        mode={head.mode}
        extensions={head.extensions}
        suggestedName={head.suggestedName}
        startIn={head.startIn}
        onPick={(choice) => settle(choice)}
      />
    </Dialog>
  );
}
