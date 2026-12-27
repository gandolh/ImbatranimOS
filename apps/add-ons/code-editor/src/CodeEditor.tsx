import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileCode2, Loader2, Save, X } from "lucide-react";
import Editor, { type OnMount } from "@monaco-editor/react";
import {
  Button,
  FileConflictError,
  Tooltip,
  UploadTooLargeError,
  BOM,
  decodeFileText,
  encodeFileText,
  savedAsUtf8Notice,
  toOldLetters,
  type Draft,
  type DraftOf,
  type FileEncoding,
  Tab as TabButton,
  Tabs,
  TabsList,
  cn,
  fileName,
  keepWindowState,
  newDraftId,
  readWindowState,
  useConfirm,
  useDraftKeeper,
  useFileConflict,
  useFileDialog,
  useOpenIntent,
  usePrompt,
  useSaveHotkey,
  useSystem,
  useUnsavedGuard,
} from "@imbatranim/ui";
import "./monacoSetup";
import { useOsMonacoTheme } from "./lib/useOsMonacoTheme";
import { languageForPath } from "./language";
import { MenuButton } from "./components/MenuButton";
import { SearchPanel } from "./components/SearchPanel";
import { NotUtf8Line } from "./components/NotUtf8Line";
import { FONT_SIZES, useEditorPrefs } from "./lib/editorPrefs";
import { isTouchPhone, NOTEPAD_MAX_BYTES } from "./lib/touchPhone";
import { editorStateFrom, editorStates, type KeptTab } from "./lib/editorState";
import { claimTabSession, forgetTabSession, saveTabSession } from "./lib/tabSession";

type StandaloneEditor = Parameters<OnMount>[0];
type MonacoInstance = typeof import("monaco-editor");
type TextModel = NonNullable<ReturnType<StandaloneEditor["getModel"]>>;
type ViewState = ReturnType<StandaloneEditor["saveViewState"]>;
type Disposable = ReturnType<TextModel["onDidChangeContent"]>;

type Tab = {
  id: string;
  root: string | null;
  path: string | null;
  name: string;
  language: string;
  /** True when the file's bytes can't be read as text, and saving them would damage the file. */
  readOnly: boolean;
  /** The id of the draft of a tab that has no file yet. */
  draftId?: string;
};

/** The most new texts one window takes over from windows that are gone. */
const MAX_LEFT = 20;

const evenBreaks = (text: string) => text.replaceAll("\r\n", "\n");

function tabId(root: string, path: string): string {
  const clean = path.replace(/^\/+/, "");
  return `file:///${encodeURI(root)}/${encodeURI(clean)}`;
}

function invalidNameReason(name: string): string | null {
  if (!name) return "Enter a name.";
  if (name.includes("/") || name.includes("\\")) return "A name cannot contain slashes.";
  if (name === "." || name === "..") return "That name is reserved.";
  if ([...name].some((c) => (c.codePointAt(0) ?? 0) < 0x20)) return "That name contains an invalid character.";
  return null;
}

export function CodeEditor({ windowId }: { windowId: string }) {
  const system = useSystem();

  const source = useOpenIntent();

  const { openFile, saveFile, pickDirectory } = useFileDialog();
  const { confirm, confirmDialog } = useConfirm();
  const { prompt, promptDialog } = usePrompt();
  const pickFile = () => void openFile({});

  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const findInputRef = useRef<HTMLInputElement>(null);

  const prefs = useEditorPrefs();
  const setPref = useEditorPrefs((s) => s.set);

  const editorRef = useRef<StandaloneEditor | null>(null);
  const monacoRef = useRef<MonacoInstance | null>(null);
  const modelsRef = useRef<Map<string, TextModel>>(new Map());
  const viewStatesRef = useRef<Map<string, ViewState>>(new Map());
  const listenersRef = useRef<Map<string, Disposable>>(new Map());
  const savedVersionRef = useRef<Map<string, number>>(new Map());
  const diskVersionRef = useRef<Map<string, string | null>>(new Map());
  const pendingContentRef = useRef<Map<string, string>>(new Map());
  const openedIdsRef = useRef<Set<string>>(new Set());
  const pendingRevealRef = useRef<Map<string, number>>(new Map());
  const lastActiveRef = useRef<string | null>(null);
  const untitledSeqRef = useRef(0);
  const keeper = useDraftKeeper();
  /** What each tab's unsaved text is a draft of, and the tab's name. */
  const draftOfRef = useRef<Map<string, { of: DraftOf; name: string }>>(new Map());
  /** The draft a tab opens with, until its model has it. */
  const pendingDraftRef = useRef<Map<string, string>>(new Map());
  /** The text of each tab's draft on the server, as far as this window knows; null while one is on its way. */
  const draftedRef = useRef<Map<string, string | null>>(new Map());
  const [line, setLine] = useState(1);

  const activeTab = tabs.find((t) => t.id === activeId) ?? null;
  const activeName = activeTab?.name ?? "";
  const readOnly = activeTab?.readOnly === true;
  const anyDirty = dirtyIds.size > 0;

  const theme = useOsMonacoTheme();

  const options = useMemo(
    () => ({
      automaticLayout: true,
      fontSize: prefs.fontSize,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      minimap: { enabled: prefs.minimap },
      wordWrap: (prefs.wordWrap ? "on" : "off") as "on" | "off",
      bracketPairColorization: { enabled: true },
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      tabSize: 2,
      readOnly,
    }),
    [prefs.fontSize, prefs.minimap, prefs.wordWrap, readOnly],
  );

  const recomputeDirty = useCallback((id: string) => {
    const model = modelsRef.current.get(id);
    if (!model) return;
    const isDirty = model.getAlternativeVersionId() !== savedVersionRef.current.get(id);
    setDirtyIds((prev) => {
      const has = prev.has(id);
      if (has === isDirty) return prev;
      const next = new Set(prev);
      if (isDirty) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  /** After a change or a save: the tab's draft is written soon, or dropped when nothing in it is unsaved. */
  const syncDraft = useCallback(
    (id: string) => {
      const model = modelsRef.current.get(id);
      const draft = draftOfRef.current.get(id);
      if (!model || !draft) return;
      const { of, name } = draft;
      const drafted = draftedRef.current;
      if (model.getAlternativeVersionId() === savedVersionRef.current.get(id)) {
        if (drafted.delete(id)) keeper.drop(of);
        return;
      }
      const text = () => model.getValue(undefined, true);
      const known = drafted.get(id);
      if (typeof known === "string" && known === text()) return;
      drafted.set(id, null);
      keeper.changed(of, () => {
        const now = text();
        drafted.set(id, now);
        return { text: now, version: diskVersionRef.current.get(id) ?? null, name };
      });
    },
    [keeper],
  );

  /** The text of a tab is saved or given up. */
  const dropDraft = useCallback(
    (id: string) => {
      const draft = draftOfRef.current.get(id);
      draftedRef.current.delete(id);
      draftOfRef.current.delete(id);
      if (draft) keeper.drop(draft.of);
    },
    [keeper],
  );

  const handleMount = useCallback<OnMount>((editor, monaco) => {
    editorRef.current = editor;
    const followCursor = () => setLine(editor.getPosition()?.lineNumber ?? 1);
    editor.onDidChangeCursorPosition(followCursor);
    editor.onDidChangeModel(followCursor);
    monacoRef.current = monaco;
    const initial = editor.getModel();
    editor.setModel(null);
    initial?.dispose();
    setReady(true);
  }, []);

  const modelFor = useCallback(
    (monaco: MonacoInstance, tab: Tab): TextModel => {
      const { id } = tab;
      const open = modelsRef.current.get(id);
      if (open) return open;
      const model = monaco.editor.createModel(
        pendingContentRef.current.get(id) ?? "",
        tab.language,
        monaco.Uri.parse(id),
      );
      pendingContentRef.current.delete(id);
      modelsRef.current.set(id, model);
      savedVersionRef.current.set(id, model.getAlternativeVersionId());
      listenersRef.current.set(
        id,
        model.onDidChangeContent(() => {
          recomputeDirty(id);
          syncDraft(id);
        }),
      );
      const draft = pendingDraftRef.current.get(id);
      pendingDraftRef.current.delete(id);
      if (draft !== undefined) {
        // An edit, so that Undo goes back to the file.
        const text = draft.startsWith(BOM) ? draft.slice(1) : draft;
        model.pushEditOperations([], [{ range: model.getFullModelRange(), text }], () => null);
      }
      return model;
    },
    [recomputeDirty, syncDraft],
  );

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !ready || !activeId) return;
    const tab = tabs.find((t) => t.id === activeId);
    if (!tab) return;

    const model = modelFor(monaco, tab);

    const prev = lastActiveRef.current;
    if (prev && prev !== activeId) {
      const prevState = editor.saveViewState();
      viewStatesRef.current.set(prev, prevState);
    }
    if (editor.getModel() !== model) {
      editor.setModel(model);
      const saved = viewStatesRef.current.get(activeId);
      if (saved) editor.restoreViewState(saved);
    }
    const reveal = pendingRevealRef.current.get(activeId);
    if (reveal !== undefined) {
      pendingRevealRef.current.delete(activeId);
      const line = Math.min(Math.max(1, reveal), model.getLineCount());
      // The first tab takes room the editor hasn't measured yet, and a line near the end would lie below its edge.
      editor.layout();
      editor.revealLineInCenter(line, monaco.editor.ScrollType.Immediate);
      editor.setPosition({ lineNumber: line, column: 1 });
    }
    lastActiveRef.current = activeId;
    editor.focus();
  }, [activeId, ready, tabs, modelFor]);

  // A tab that opened with a draft is unsaved from the start, in front or not, so its model can't wait.
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco || !ready) return;
    for (const tab of tabs) if (pendingDraftRef.current.has(tab.id)) modelFor(monaco, tab);
  }, [ready, tabs, modelFor]);

  const openTargets = useCallback(
    async (
      targets: { root: string; path: string; revealLine?: number }[],
      {
        quiet = false,
      }: {
        quiet?: boolean;
      } = {},
    ) => {
      if (targets.length === 0) return;

      const toLoad: { id: string; root: string; path: string }[] = [];
      const alreadyOpen: string[] = [];
      for (const t of targets) {
        const id = tabId(t.root, t.path);
        if (t.revealLine !== undefined) pendingRevealRef.current.set(id, t.revealLine);
        if (openedIdsRef.current.has(id)) {
          alreadyOpen.push(id);
          continue;
        }
        openedIdsRef.current.add(id);
        toLoad.push({ id, root: t.root, path: t.path });
      }
      if (toLoad.length === 0 && alreadyOpen.length === 0) return;

      if (toLoad.length === 0) {
        const id = alreadyOpen[alreadyOpen.length - 1];
        setActiveId(id);
        const pending = pendingRevealRef.current.get(id);
        const editor = editorRef.current;
        const model = modelsRef.current.get(id);
        if (pending !== undefined && editor && model && lastActiveRef.current === id) {
          pendingRevealRef.current.delete(id);
          const line = Math.min(Math.max(1, pending), model.getLineCount());
          editor.revealLineInCenter(line);
          editor.setPosition({ lineNumber: line, column: 1 });
          editor.focus();
        }
        return;
      }
      setLoading(true);
      if (!quiet) setError(null);
      const toNotepad = !quiet && isTouchPhone();
      let handedOver = false;
      for (const t of toLoad) {
        try {
          const of = { root: t.root, path: t.path };
          const { bytes, version } = await system.fs.readWithVersion(t.root, t.path).catch(async (err: unknown) => {
            // The file is gone or can't be read now, and its draft is all there is of the text.
            const draft = await keeper.load(of);
            if (!draft) throw err;
            return { bytes: new ArrayBuffer(0), version: draft.version };
          });
          if (toNotepad && bytes.byteLength <= NOTEPAD_MAX_BYTES) {
            openedIdsRef.current.delete(t.id);
            pendingRevealRef.current.delete(t.id);
            system.notify({
              title: "Opened in Notepad",
              body: `Code Editor's editor, Monaco, does not support mobile browsers, so Notepad opened ${fileName(t.path, "the file")}.`,
              level: "info",
            });
            system.intents.openApp("notepad", { openPath: t.path, root: t.root });
            handedOver = true;
            continue;
          }
          const { text, encoding } = decodeFileText(bytes);
          draftOfRef.current.set(t.id, { of, name: fileName(t.path, "untitled") });
          const draft = encoding === null ? null : await keeper.load(of);
          const changed = draft !== null && evenBreaks(draft.text) !== evenBreaks(text);
          if (draft && !changed) keeper.drop(of);
          if (changed) {
            pendingDraftRef.current.set(t.id, draft.text);
            draftedRef.current.set(t.id, draft.text);
          }
          encodingRef.current.set(t.id, encoding ?? "utf-8");
          pendingContentRef.current.set(t.id, text);
          // Saving goes from the version the text was written on, so a file changed since is asked about.
          diskVersionRef.current.set(t.id, (changed ? draft.version : null) ?? version);
          const tab: Tab = {
            id: t.id,
            root: t.root,
            path: t.path,
            name: fileName(t.path, "untitled"),
            language: languageForPath(t.path),
            readOnly: encoding === null,
          };
          setTabs((prev) => (prev.some((x) => x.id === tab.id) ? prev : [...prev, tab]));
          setActiveId(t.id);
          if (!quiet) system.fs.recordRecent(t.root, t.path);
        } catch (err) {
          openedIdsRef.current.delete(t.id);
          pendingRevealRef.current.delete(t.id);
          // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
          console.error("[code-editor] failed to open", t.path, err);
          setError("Could not open this file.");
        }
      }
      setLoading(false);
      if (handedOver && openedIdsRef.current.size === 0) system.window.requestClose();
    },
    [system, keeper],
  );

  /** A tab with no file: a new one, or one that comes back with the draft it had. */
  const addNew = useCallback((draftId: string, name: string, draft: Draft | null = null): string => {
    const id = `untitled:///${++untitledSeqRef.current}/${encodeURIComponent(name)}`;
    openedIdsRef.current.add(id);
    draftOfRef.current.set(id, { of: { id: draftId }, name });
    if (draft) {
      pendingDraftRef.current.set(id, draft.text);
      draftedRef.current.set(id, draft.text);
    }
    setTabs((prev) => [
      ...prev,
      { id, root: null, path: null, name, language: languageForPath(name), readOnly: false, draftId },
    ]);
    setActiveId(id);
    return id;
  }, []);

  const openPath = useCallback(
    (root: string, path: string, opts: { revealLine?: number } = {}) => {
      void openTargets([{ root, path, revealLine: opts.revealLine }]);
    },
    [openTargets],
  );

  const [started, setStarted] = useState(false);
  const [nothingKept, setNothingKept] = useState(false);

  /** The tabs from before a reload, in their order, with the one that was in front there again. */
  const bringBack = useCallback(async () => {
    const claimed = claimTabSession(windowId);
    const kept = editorStateFrom(readWindowState(system.window));
    const all: KeptTab[] = kept ? [...kept.tabs] : [...claimed];
    if (kept?.more) {
      const known = new Set(kept.tabs.map((tab) => ("path" in tab ? tabId(tab.root, tab.path) : tab.id)));
      all.push(...claimed.filter((tab) => !known.has(tabId(tab.root, tab.path))));
    }
    await Promise.all(all.flatMap((tab) => ("path" in tab ? [system.fs.reopenRecent(tab.root, tab.path)] : [])));
    let front: string | null = null;
    for (const tab of all) {
      let id: string;
      if ("path" in tab) {
        await openTargets([tab], { quiet: true });
        id = tabId(tab.root, tab.path);
      } else id = addNew(tab.id, tab.name, await keeper.load({ id: tab.id }));
      if (kept && tab === kept.tabs[kept.front] && openedIdsRef.current.has(id)) {
        pendingRevealRef.current.set(id, kept.line);
        front = id;
      }
    }
    if (front !== null) setActiveId(front);
    setNothingKept(kept === null && all.length === 0);
    setStarted(true);
  }, [addNew, keeper, openTargets, system, windowId]);

  const startRef = useRef<Promise<void> | null>(null);
  useEffect(() => {
    startRef.current ??= bringBack();
    if (source) void startRef.current.then(() => openTargets([{ root: source.root, path: source.path }]));
  }, [source, openTargets, bringBack]);

  // A window that opens with nothing asks for the new texts of windows that are gone.
  const askedRef = useRef(false);
  useEffect(() => {
    if (!started || !nothingKept || source || askedRef.current || !system.drafts) return;
    askedRef.current = true;
    void (async () => {
      for (let n = 0; n < MAX_LEFT; n++) {
        const draftId = newDraftId();
        const draft = await keeper.load({ id: draftId }, { left: true });
        if (!draft) return;
        addNew(draftId, draft.name ?? "untitled.txt", draft);
      }
    })();
  }, [started, nothingKept, source, addNew, keeper, system]);

  useEffect(() => {
    if (!started) return;
    const kept = tabs.flatMap((t): KeptTab[] => {
      if (t.root !== null && t.path !== null) return [{ root: t.root, path: t.path }];
      return t.draftId === undefined ? [] : [{ id: t.draftId, name: t.name }];
    });
    const front = tabs.findIndex((t) => t.id === activeId);
    keepWindowState(system.window, ...editorStates(kept, Math.max(0, front), line));
  }, [started, tabs, activeId, line, system]);

  useEffect(() => {
    saveTabSession(
      windowId,
      tabs
        .filter((t): t is Tab & { root: string; path: string } => t.root !== null && t.path !== null)
        .map((t) => ({ root: t.root, path: t.path })),
    );
  }, [tabs, windowId]);

  useEffect(() => {
    let leaving = false;
    const onPageHide = () => {
      leaving = true;
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (!leaving) forgetTabSession(windowId);
    };
  }, [windowId]);

  useEffect(() => {
    const models = modelsRef.current;
    const listeners = listenersRef.current;
    return () => {
      listeners.forEach((d) => d.dispose());
      models.forEach((m) => m.dispose());
      listeners.clear();
      models.clear();
    };
  }, []);

  const { ask: askConflict, dialog: conflictDialog } = useFileConflict();
  /** How each open file is read and written, by tab id. A new one is UTF-8. */
  const encodingRef = useRef(new Map<string, FileEncoding>());

  /** Puts in the model what an old file holds for ș and ț, with the cursor where it was. */
  const showOldLetters = useCallback((model: TextModel) => {
    const value = model.getValue(undefined, true);
    if (toOldLetters(value) === value) return;
    const editor = editorRef.current?.getModel() === model ? editorRef.current : null;
    const viewState = editor?.saveViewState() ?? null;
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: toOldLetters(value) }], () => null);
    if (viewState) editor?.restoreViewState(viewState);
  }, []);

  const writeTab = useCallback(
    /** `as` is "utf-8" for "Save as", whatever the file was before. */
    async (id: string, root: string, path: string, name: string, as?: FileEncoding): Promise<boolean> => {
      const model = modelsRef.current.get(id);
      if (!model) return false;
      const encoding = as ?? encodingRef.current.get(id) ?? "utf-8";
      setSaving(true);
      setError(null);
      try {
        if (useEditorPrefs.getState().formatOnSave && editorRef.current?.getModel() === model) {
          await editorRef.current.getAction("editor.action.formatDocument")?.run();
        }
        const uploadedVersion = model.getAlternativeVersionId();
        const text = model.getValue(undefined, true);
        const target = tabId(root, path);
        // Monaco evens out mixed line breaks, so an old file that nobody changed is not written.
        if (encoding === "windows-1250" && !as && uploadedVersion === savedVersionRef.current.get(id)) return true;
        const out = encodeFileText(text, encoding);
        const upload = (expected?: string) => system.fs.upload(root, path, out.bytes, name, { expected });
        let written: { version: string | null };
        try {
          written = await upload(target === id ? (diskVersionRef.current.get(id) ?? undefined) : undefined);
        } catch (err) {
          if (!(err instanceof FileConflictError)) throw err;
          const choice = await askConflict(name);
          if (choice === "cancel") return false;
          if (choice === "reload") {
            const fresh = await system.fs.readWithVersion(root, path);
            const { text: onDisk, encoding: read } = decodeFileText(fresh.bytes);
            encodingRef.current.set(id, read ?? "utf-8");
            const marked = onDisk.startsWith(BOM);
            const windows = onDisk.split("\r\n").length - 1;
            const eol = windows > onDisk.split("\n").length - 1 - windows ? "\r\n" : "\n";
            // A model's byte order mark and line ending are set with its whole value; an edit,
            // which can be undone, leaves both.
            if (marked !== model.getValue(undefined, true).startsWith(BOM) || eol !== model.getEOL())
              model.setValue(onDisk);
            else {
              model.pushEditOperations(
                [],
                [{ range: model.getFullModelRange(), text: marked ? onDisk.slice(1) : onDisk }],
                () => null,
              );
            }
            setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, readOnly: read === null } : t)));
            diskVersionRef.current.set(id, fresh.version);
            savedVersionRef.current.set(id, model.getAlternativeVersionId());
            recomputeDirty(id);
            syncDraft(id);
            return false;
          }
          written = await upload();
        }
        diskVersionRef.current.set(target, written.version);
        encodingRef.current.set(target, out.encoding);
        let savedVersion = uploadedVersion;
        if (out.encoding === "windows-1250") {
          const untouched = model.getAlternativeVersionId() === uploadedVersion;
          showOldLetters(model);
          if (untouched) savedVersion = model.getAlternativeVersionId();
        }
        if (out.missing !== null) system.notify({ title: name, body: savedAsUtf8Notice(out.missing), level: "info" });
        savedVersionRef.current.set(id, savedVersion);
        recomputeDirty(id);
        if (target === id) syncDraft(id);
        else keeper.drop({ root, path });
        return true;
      } catch (err) {
        if (err instanceof UploadTooLargeError) {
          setError(err.message);
        } else {
          // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
          console.error("[code-editor] failed to save", err);
          setError("Could not save this file.");
        }
        return false;
      } finally {
        setSaving(false);
      }
    },
    [recomputeDirty, syncDraft, keeper, system, askConflict, showOldLetters],
  );

  const handleSaveAs = useCallback(async () => {
    const tab = tabs.find((t) => t.id === activeId);
    if (!tab || tab.readOnly || saving) return;
    const choice = await saveFile({ title: "Save as", suggestedName: tab.name });
    if (!choice) return;

    const newId = tabId(choice.root, choice.path);
    if (newId !== tab.id && tabs.some((t) => t.id === newId)) {
      setError("That file is already open in another tab.");
      return;
    }

    const name = fileName(choice.path, tab.name);
    const ok = await writeTab(tab.id, choice.root, choice.path, name, "utf-8");
    if (!ok || newId === tab.id) return;

    const oldId = tab.id;
    dropDraft(oldId);
    draftOfRef.current.set(newId, { of: { root: choice.root, path: choice.path }, name });
    const model = modelsRef.current.get(oldId);
    const value = model?.getValue(undefined, true) ?? "";
    const editor = editorRef.current;
    const viewState = editor?.saveViewState() ?? null;
    if (editor && model && editor.getModel() === model) editor.setModel(null);
    listenersRef.current.get(oldId)?.dispose();
    listenersRef.current.delete(oldId);
    model?.dispose();
    modelsRef.current.delete(oldId);
    viewStatesRef.current.delete(oldId);
    savedVersionRef.current.delete(oldId);
    diskVersionRef.current.delete(oldId);
    pendingContentRef.current.delete(oldId);
    openedIdsRef.current.delete(oldId);
    openedIdsRef.current.add(newId);
    if (lastActiveRef.current === oldId) lastActiveRef.current = null;

    pendingContentRef.current.set(newId, value);
    if (viewState) viewStatesRef.current.set(newId, viewState);
    setTabs((prev) =>
      prev.map((t) =>
        t.id === oldId
          ? {
              id: newId,
              root: choice.root,
              path: choice.path,
              name,
              language: languageForPath(choice.path),
              readOnly: false,
            }
          : t,
      ),
    );
    setDirtyIds((prev) => {
      if (!prev.has(oldId)) return prev;
      const next = new Set(prev);
      next.delete(oldId);
      return next;
    });
    setActiveId(newId);
  }, [activeId, tabs, saving, saveFile, writeTab, dropDraft]);

  const handleSave = useCallback(async () => {
    const tab = tabs.find((t) => t.id === activeId);
    if (!tab || tab.readOnly || saving) return;
    if (tab.root === null || tab.path === null) {
      await handleSaveAs();
      return;
    }
    await writeTab(tab.id, tab.root, tab.path, tab.name);
  }, [activeId, tabs, saving, writeTab, handleSaveAs]);

  useSaveHotkey(handleSave);

  const openFindInFiles = useCallback(() => {
    setFindOpen(true);
    requestAnimationFrame(() => findInputRef.current?.focus());
  }, []);

  const closeFindInFiles = useCallback(() => {
    setFindOpen(false);
    requestAnimationFrame(() => editorRef.current?.focus());
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
      if (e.key.toLowerCase() !== "f") return;
      if (!system.window.isFocused()) return;
      e.preventDefault();
      e.stopPropagation();
      openFindInFiles();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [system, openFindInFiles]);

  const handleSaveAllDirty = useCallback(async () => {
    for (const tab of tabs) {
      if (!dirtyIds.has(tab.id)) continue;
      if (tab.root === null || tab.path === null) continue;
      await writeTab(tab.id, tab.root, tab.path, tab.name);
    }
  }, [tabs, dirtyIds, writeTab]);

  const unsavedDialog = useUnsavedGuard(anyDirty, activeName, handleSaveAllDirty);

  const handleNewFile = useCallback(async () => {
    const raw = await prompt({
      title: "New file",
      message: "Include the extension. It decides the syntax highlighting.",
      placeholder: "script.ts",
      confirmLabel: "Create",
    });
    if (raw === null) return;
    const name = raw.trim();
    const reason = invalidNameReason(name);
    if (reason) {
      setError(reason);
      return;
    }
    setError(null);
    addNew(newDraftId(), name);
  }, [prompt, addNew]);

  const handleNewFolder = useCallback(async () => {
    const where = await pickDirectory({ title: "Choose a place for the new folder" });
    if (!where) return;
    const raw = await prompt({
      title: "New folder",
      message: `Inside /${where.path}`,
      placeholder: "src",
      confirmLabel: "Create",
    });
    if (raw === null) return;
    const name = raw.trim();
    const reason = invalidNameReason(name);
    if (reason) {
      setError(reason);
      return;
    }
    try {
      await system.http.post("/files/directory", {
        root: where.root,
        path: where.path ? `${where.path}/${name}` : name,
      });
      setError(null);
    } catch (err) {
      // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
      console.error("[code-editor] failed to create folder", err);
      setError("Could not create that folder.");
    }
  }, [pickDirectory, prompt, system]);

  const closeTab = useCallback(
    async (id: string) => {
      const tab = tabs.find((t) => t.id === id);
      if (dirtyIds.has(id)) {
        const ok = await confirm({
          title: "Unsaved changes",
          message: `"${tab?.name ?? "This file"}" has unsaved changes. Close without saving?`,
          confirmLabel: "Discard",
          destructive: true,
        });
        if (!ok) return;
      }
      if (draftedRef.current.has(id)) dropDraft(id);
      else draftOfRef.current.delete(id);
      const model = modelsRef.current.get(id);
      const editor = editorRef.current;
      if (editor && model && editor.getModel() === model) editor.setModel(null);
      listenersRef.current.get(id)?.dispose();
      listenersRef.current.delete(id);
      model?.dispose();
      modelsRef.current.delete(id);
      viewStatesRef.current.delete(id);
      savedVersionRef.current.delete(id);
      diskVersionRef.current.delete(id);
      pendingContentRef.current.delete(id);
      openedIdsRef.current.delete(id);
      if (lastActiveRef.current === id) lastActiveRef.current = null;

      const remaining = tabs.filter((t) => t.id !== id);
      setTabs(remaining);
      setDirtyIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (activeId === id) {
        const idx = tabs.findIndex((t) => t.id === id);
        const nextTab = remaining[idx] ?? remaining[idx - 1] ?? null;
        setActiveId(nextTab?.id ?? null);
      }
    },
    [tabs, dirtyIds, activeId, confirm, dropDraft],
  );

  const goToLine = useCallback(() => {
    editorRef.current?.focus();
    void editorRef.current?.getAction("editor.action.gotoLine")?.run();
  }, []);

  const findInFile = useCallback(() => {
    editorRef.current?.focus();
    void editorRef.current?.getAction("actions.find")?.run();
  }, []);

  const formatNow = useCallback(() => {
    editorRef.current?.focus();
    void editorRef.current?.getAction("editor.action.formatDocument")?.run();
  }, []);

  const hasTabs = tabs.length > 0;
  const activeDirty = activeId != null && dirtyIds.has(activeId);

  return (
    <div className="bg-surface-container-lowest flex h-full flex-col">
      <div className="border-outline-variant bg-surface-container-low flex items-center gap-1 border-b px-1 py-0.5">
        <MenuButton
          label="File"
          items={[
            { label: "New file…", hint: "name + extension", onSelect: () => void handleNewFile() },
            { label: "New folder…", onSelect: () => void handleNewFolder() },
            { type: "separator" },
            { label: "Open…", onSelect: pickFile },
            { type: "separator" },
            {
              label: "Save",
              hint: "Ctrl+S",
              disabled: !activeTab || saving || readOnly,
              onSelect: () => void handleSave(),
            },
            {
              label: "Save As…",
              disabled: !activeTab || saving || readOnly,
              onSelect: () => void handleSaveAs(),
            },
            { type: "separator" },
            {
              label: "Close tab",
              disabled: !activeId,
              onSelect: () => {
                if (activeId) void closeTab(activeId);
              },
            },
          ]}
        />

        <MenuButton
          label="Edit"
          items={[
            { label: "Find…", hint: "Ctrl+F", disabled: !activeTab, onSelect: findInFile },
            { label: "Go to line…", hint: "Ctrl+G", disabled: !activeTab, onSelect: goToLine },
            { label: "Find in files…", hint: "Ctrl+Shift+F", onSelect: openFindInFiles },
            { type: "separator" },
            {
              label: "Format document",
              hint: "Shift+Alt+F",
              disabled: !activeTab || readOnly,
              onSelect: formatNow,
            },
          ]}
        />

        <MenuButton
          label="View"
          items={[
            {
              label: "Minimap",
              checked: prefs.minimap,
              onSelect: () => setPref("minimap", !prefs.minimap),
            },
            {
              label: "Word wrap",
              checked: prefs.wordWrap,
              onSelect: () => setPref("wordWrap", !prefs.wordWrap),
            },
            {
              label: "Format on save",
              checked: prefs.formatOnSave,
              onSelect: () => setPref("formatOnSave", !prefs.formatOnSave),
            },
            { type: "separator" },
            ...FONT_SIZES.map((size) => ({
              label: `Font size ${size}`,
              checked: prefs.fontSize === size,
              onSelect: () => setPref("fontSize", size),
            })),
          ]}
        />

        <div className="w-1" />

        <Tooltip content="Save (Ctrl+S)">
          <Button
            variant="default"
            size="sm"
            className="flex items-center gap-1"
            onClick={() => void handleSave()}
            disabled={saving || loading || !activeDirty}
          >
            {saving ? <Loader2 size={12} className="motion-safe:animate-spin" /> : <Save size={12} />}
            Save
          </Button>
        </Tooltip>

        <div className="flex-1" />

        {error && <span className="text-error font-ui text-label mr-2 max-w-[280px] truncate">{error}</span>}
        <span className="font-ui text-on-surface-variant text-label max-w-[220px] truncate">
          {activeName}
          {activeDirty ? " •" : ""}
        </span>
      </div>

      {hasTabs && (
        <Tabs value={activeId} onValueChange={(next) => setActiveId(next as string)}>
          <TabsList
            activateOnFocus={false}
            className="border-outline-variant bg-surface-container-low flex items-stretch gap-px overflow-x-auto border-b"
          >
            {tabs.map((tab) => {
              const isDirty = dirtyIds.has(tab.id);
              return (
                <TabButton
                  key={tab.id}
                  value={tab.id}
                  nativeButton={false}
                  render={<div />}
                  className={({ active }) =>
                    cn(
                      "font-ui group text-label flex max-w-[200px] cursor-pointer items-center gap-1.5 px-2.5 py-1 whitespace-nowrap",
                      active
                        ? "bg-surface-container-lowest text-on-surface"
                        : "text-on-surface-variant hover:bg-surface-container-high",
                    )
                  }
                  title={tab.path ?? `${tab.name}, not saved yet`}
                >
                  <span className="truncate">{tab.name}</span>
                  <button
                    type="button"
                    aria-label={`Close ${tab.name}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      void closeTab(tab.id);
                    }}
                    className={cn(
                      "focus-visible:ring-primary hover:bg-surface-container-highest flex h-4 w-4 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset",
                      isDirty ? "text-on-surface" : "text-on-surface-variant",
                    )}
                  >
                    {isDirty ? <span className="bg-on-surface-variant h-1.5 w-1.5 group-hover:hidden" /> : null}
                    <X size={12} className={cn(isDirty && "hidden group-hover:block")} />
                  </button>
                </TabButton>
              );
            })}
          </TabsList>
        </Tabs>
      )}

      {readOnly && <NotUtf8Line />}

      <div className="relative min-h-0 flex-1">
        <Editor
          theme={theme}
          options={options}
          onMount={handleMount}
          keepCurrentModel
          loading={
            <div className="text-on-surface-variant font-ui text-control flex items-center gap-2">
              <Loader2 size={16} className="motion-safe:animate-spin" />
              Loading editor…
            </div>
          }
        />

        {loading && (
          <div className="bg-surface-container-lowest text-on-surface-variant font-ui text-control absolute inset-0 flex items-center justify-center gap-2">
            <Loader2 size={16} className="motion-safe:animate-spin" />
            Loading file…
          </div>
        )}

        {!hasTabs && !loading && (
          <div className="bg-surface-container-lowest text-on-surface-variant absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
            <FileCode2 size={40} strokeWidth={1} />
            <span className="font-ui text-control">Nothing open</span>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="primary" onClick={pickFile}>
                Open a file
              </Button>
              <Button size="sm" variant="default" onClick={() => void handleNewFile()}>
                New file
              </Button>
            </div>
          </div>
        )}
      </div>

      {findOpen && (
        <SearchPanel
          root={activeTab?.root ?? "home"}
          inputRef={findInputRef}
          onClose={closeFindInFiles}
          onOpenAt={(path, line) => openPath(activeTab?.root ?? "home", path, { revealLine: line })}
          onPickScope={async () => {
            const picked = await pickDirectory({ title: "Search in folder" });
            return picked ? picked.path : null;
          }}
        />
      )}

      {confirmDialog}
      {promptDialog}
      {unsavedDialog}
      {conflictDialog}
    </div>
  );
}
