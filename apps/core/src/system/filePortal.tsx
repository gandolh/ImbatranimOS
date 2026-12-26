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
  /** In the `open` mode: several files at once. */
  multiple?: boolean;
  resolve: (choices: FileChoice[] | null) => void;
};

type PortalStore = {
  queue: PickRequest[];
  push: (req: PickRequest) => void;
  /** Resolve the front request and show the next one. */
  settle: (choices: FileChoice[] | null) => void;
  /** Take a request back, in front or in the queue: it ends as if its dialog had been closed. */
  withdraw: (id: number) => void;
};

const usePortalStore = create<PortalStore>((set, get) => ({
  queue: [],
  push: (req) => set((s) => ({ queue: [...s.queue, req] })),
  settle: (choices) => {
    const [head, ...rest] = get().queue;
    set({ queue: rest });
    head?.resolve(choices);
  },
  withdraw: (id) => {
    const taken = get().queue.find((req) => req.id === id);
    set((s) => ({ queue: s.queue.filter((req) => req !== taken) }));
    taken?.resolve(null);
  },
}));

let nextId = 1;

type Ask = Omit<PickRequest, "id" | "resolve">;

/** Every file the user chose, or null when the dialog was closed. `gone` takes the request back. */
// eslint-disable-next-line react-refresh/only-export-components
export function requestFiles(req: Ask, gone?: AbortSignal): Promise<FileChoice[] | null> {
  return new Promise((resolve) => {
    const id = nextId++;
    usePortalStore.getState().push({ ...req, id, resolve });
    gone?.addEventListener("abort", () => usePortalStore.getState().withdraw(id));
  });
}

// eslint-disable-next-line react-refresh/only-export-components
export async function requestPick(req: Omit<Ask, "multiple">): Promise<FileChoice | null> {
  return (await requestFiles(req))?.[0] ?? null;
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
        multiple={head.multiple}
        onPick={(choices) => settle(choices)}
      />
    </Dialog>
  );
}
