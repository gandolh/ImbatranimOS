import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { Button, keepWindowState, newDraftId, readWindowState, useFileDialog, useSystem } from "@imbatranim/ui";
import { NoteEditor } from "./components/NoteEditor";
import { useNotepadStore, type OpenDoc } from "./store/notepadStore";
import { useNotesRootHasFilesQuery } from "./queries/notepadQueries";
import { docFrom } from "./lib/docState";
import { defaultRoot, formatBytes, isTooLarge, MAX_OPEN_BYTES, type NotepadRoot } from "./lib/notepadRoot";

function rootOf(value: unknown): NotepadRoot {
  return value === "notes" ? "notes" : "home";
}

export function Notepad({ windowId }: { windowId: string }) {
  const system = useSystem();
  const doc = useNotepadStore((s) => s.editorMap[windowId]);
  const setEditor = useNotepadStore((s) => s.setEditor);
  const clearEditor = useNotepadStore((s) => s.clearEditor);

  const legacyQuery = useNotesRootHasFilesQuery();
  const initialRoot = defaultRoot(legacyQuery.data ?? null);

  const { openFile } = useFileDialog();
  const [checking, setChecking] = useState(false);

  const openDoc = useCallback(
    async (next: OpenDoc) => {
      setChecking(true);
      try {
        const dir = next.path.includes("/") ? next.path.slice(0, next.path.lastIndexOf("/")) : "";
        const res = await system.http.get<{ name: string; path: string; size?: number }[]>("/files", {
          params: { root: next.root, path: dir },
        });
        const entry = res.data.find((e) => e.path === next.path);
        const size = entry?.size ?? NaN;
        if (isTooLarge(size)) {
          system.notify({
            title: "Too large for Notepad",
            body: `${next.path.split("/").pop()} is ${formatBytes(size)}. Notepad holds the whole file in memory, so anything over ${formatBytes(MAX_OPEN_BYTES)} types badly. Opening it in Code Editor instead.`,
            level: "warning",
          });
          system.intents.openApp("code-editor", { openPath: next.path, root: next.root });
          system.window.requestClose();
          return;
        }
      } catch {
        // Could not read the size. Opening is the better failure than blocking the
        // user out of their own file.
      } finally {
        setChecking(false);
      }
      setEditor(windowId, next);
      system.fs.recordRecent(next.root, next.path);
    },
    [setEditor, system, windowId],
  );

  /** What the window opens with when nobody handed it a file: its note from before a reload, or a lost one. */
  const bringBack = useCallback(async () => {
    const kept = readWindowState(system.window);
    const was = docFrom(kept);
    if (was?.isNew) return setEditor(windowId, was);
    if (was) {
      await system.fs.reopenRecent(was.root, was.path);
      return openDoc(was);
    }
    // Any state means the window was here before, with nothing open.
    if (kept || !system.drafts) return;
    const draftId = newDraftId();
    const left = await system.drafts.load({ id: draftId }, { left: true }).catch(() => null);
    if (!left) return;
    // A file may have been picked meanwhile. The text is found again by the next empty window after this one.
    if (useNotepadStore.getState().editorMap[windowId]) return;
    setEditor(windowId, { root: "home", path: left.name ?? "untitled.txt", isNew: true, draftId });
  }, [openDoc, setEditor, system, windowId]);

  const [started, setStarted] = useState(false);
  const consumedRef = useRef(false);
  useEffect(() => {
    if (consumedRef.current) return;
    consumedRef.current = true;
    const intent = system.intents.consume<{ openPath?: string; root?: string }>();
    const start = async () => {
      if (doc) return;
      if (intent?.openPath) await openDoc({ root: rootOf(intent.root), path: intent.openPath });
      else await bringBack();
    };
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    void start().finally(() => setStarted(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowId]);

  useEffect(() => {
    if (started && !doc) keepWindowState(system.window, {});
  }, [started, doc, system]);

  const pick = useCallback(async () => {
    const choice = await openFile({
      title: "Open in Notepad",
      extensions: ["txt", "log", "md", "markdown", "json", "csv", "conf", "ini", "yaml", "yml"],
    });
    if (!choice) return;
    await openDoc({ root: rootOf(choice.root), path: choice.path });
  }, [openFile, openDoc]);

  function handleOpenInNewWindow(next: OpenDoc) {
    const newWindowId = system.intents.openApp("notepad");
    if (!newWindowId) return;
    setEditor(newWindowId, next);
  }

  if (doc) {
    return <NoteEditor windowId={windowId} doc={doc} onBack={() => clearEditor(windowId)} />;
  }

  return (
    <div className="bg-surface-container-lowest text-on-surface-variant flex h-full flex-col items-center justify-center gap-3 text-center">
      <FileText size={40} strokeWidth={1} />
      <span className="font-ui text-control">Nothing open</span>

      {checking && (
        <span className="font-ui text-label flex items-center gap-1">
          <Loader2 size={11} className="motion-safe:animate-spin" /> checking the file…
        </span>
      )}

      <Button size="sm" variant="primary" onClick={() => void pick()}>
        Open a file
      </Button>

      {legacyQuery.data === true && (
        <span className="font-ui text-label max-w-[300px]">
          Your existing notes are under the <span className="font-semibold">Notes</span> location in the picker. New
          files belong in <span className="font-semibold">Home</span>, where every other app can see them.
        </span>
      )}

      <button
        className="font-ui focus-visible:ring-primary text-label [@media(hover:none)_and_(pointer:coarse)]:before:h-target underline outline-none focus-visible:ring-2 focus-visible:ring-inset [@media(hover:none)_and_(pointer:coarse)]:relative [@media(hover:none)_and_(pointer:coarse)]:before:absolute [@media(hover:none)_and_(pointer:coarse)]:before:inset-x-0 [@media(hover:none)_and_(pointer:coarse)]:before:top-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:-translate-y-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:content-['']"
        onClick={() =>
          handleOpenInNewWindow({
            root: initialRoot ?? "home",
            path: "untitled.txt",
            isNew: true,
            draftId: newDraftId(),
          })
        }
      >
        or start a new file in a new window
      </button>
    </div>
  );
}
