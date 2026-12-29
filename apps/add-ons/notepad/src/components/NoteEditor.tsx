import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Link2, Loader2, PanelLeft, Save, Unlink2, WrapText } from "lucide-react";
import {
  Button,
  cn,
  FileConflictError,
  fileName,
  keepWindowState,
  reportFileFailure,
  savedAsUtf8Notice,
  ScrollArea,
  Tooltip,
  UploadTooLargeError,
  useDraftKeeper,
  useElementSize,
  useFileConflict,
  useSaveHotkey,
  useSystem,
  useUnsavedGuard,
  toOldLetters,
  type Draft,
  type DraftOf,
  type FileEncoding,
  Radio,
  RadioGroup,
  Toggle,
  UnsavedChangesDialog,
} from "@imbatranim/ui";
import { useNoteFileQuery, useUpdateFileMutation } from "../queries/notepadQueries";
import { useNotepadStore, type OpenDoc } from "../store/notepadStore";
import { FindBar } from "./FindBar";
import { FormatToolbar } from "./FormatToolbar";
import { Outline } from "./Outline";
import { SplitDivider } from "./SplitDivider";
import { useLineTops } from "../hooks/useLineTops";
import { useScrollSync } from "../hooks/useScrollSync";
import { useMarkdownView } from "../store/markdownViewStore";
import { defaultViewMode, isMarkdownFile, VIEW_MODE_OPTIONS, type ViewMode } from "../lib/viewMode";
import { applyFormat, keyToFormat, type FormatKind } from "../lib/formatActions";
import { IMAGE_EXTENSIONS, startOfLine } from "../lib/editorText";
import { keptDoc } from "../lib/docState";
import { baseName, linkTarget } from "../lib/linkTarget";
import { parseHeadings } from "../lib/outline";
import { toggleTaskAtLine } from "../lib/markdownMarkers";
import type { LineEnding } from "../lib/lineEndings";
import type { NoteFile } from "../types";
import {
  assetDir,
  dirOf,
  extensionForMime,
  imageMarkdown,
  relativeFrom,
  safeBaseName,
  uniqueName,
} from "../lib/assetPaths";
import {
  caretPosition,
  findMatches,
  matchIndexFrom,
  minimalEdit,
  replaceAll,
  replaceRange,
  textStats,
} from "../lib/findReplace";

const MarkdownPreview = lazy(() => import("./MarkdownPreview").then((m) => ({ default: m.MarkdownPreview })));

type FsEntry = { name: string; path: string; type: "file" | "directory" };

function statusOf(err: unknown): number | undefined {
  return (err as { response?: { status?: number } }).response?.status;
}

export function NoteEditor({ windowId, doc, onBack }: { windowId: string; doc: OpenDoc; onBack: () => void }) {
  const system = useSystem();
  const { root, path } = doc;
  const { data: file, isLoading, isError, refetch } = useNoteFileQuery(root, doc.isNew ? undefined : path);
  const updateMutation = useUpdateFileMutation();

  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [savedVersion, setSavedVersion] = useState<string | null>(null);
  const [format, setFormat] = useState<{ eol: LineEnding; bom: boolean; encoding: FileEncoding | null }>({
    eol: "\n",
    bom: false,
    encoding: "utf-8",
  });
  // Saving the text of a file that can't be read would damage it, so nothing may change it here.
  const readOnly = format.encoding === null;
  const markdown = isMarkdownFile(path);
  const [mode, setMode] = useState<ViewMode>(() => defaultViewMode(path));
  const { settings, update, dragRatio, commitRatio } = useMarkdownView();
  const [imageBusy, setImageBusy] = useState(false);
  const [editorEl, setEditorEl] = useState<HTMLTextAreaElement | null>(null);
  const [previewEl, setPreviewEl] = useState<HTMLDivElement | null>(null);
  const attachPreview = useCallback((el: HTMLDivElement | null) => setPreviewEl(el), []);
  const [paneBox, attachPanes] = useElementSize();
  const [wrap, setWrap] = useState(true);
  const [caret, setCaret] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [findOpen, setFindOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchIndex, setMatchIndex] = useState(0);

  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const attachEditor = useCallback((el: HTMLTextAreaElement | null) => {
    textRef.current = el;
    setEditorEl(el);
  }, []);
  const findInputRef = useRef<HTMLInputElement>(null);

  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const key = `${root}:${path}`;
  const keeper = useDraftKeeper();
  /** What this window's unsaved text is a draft of; null for one that can't have a draft. */
  const draftOf = useMemo<DraftOf | null>(() => {
    if (!doc.isNew) return { root, path };
    return doc.draftId === undefined ? null : { id: doc.draftId };
  }, [doc.isNew, doc.draftId, root, path]);
  const [draft, setDraft] = useState<{ key: string; found: Draft | null } | null>(null);
  /** The text the server has as a draft, as far as this window knows, and whether a newer one is on its way. */
  const draftedRef = useRef<{ text: string | null; pending: boolean }>({ text: null, pending: false });
  const wantsDraft = system.drafts !== undefined && draftOf !== null && loadedKey !== key;
  useEffect(() => {
    if (!wantsDraft || !draftOf) return;
    let gone = false;
    void keeper.load(draftOf).then((found) => {
      if (gone) return;
      if (found) draftedRef.current.text = found.text;
      setDraft({ key, found });
    });
    return () => {
      gone = true;
    };
  }, [wantsDraft, draftOf, key, keeper]);
  const draftRead = !wantsDraft || draft?.key === key;
  const found = draft?.key === key ? draft.found : null;
  const load = useCallback((from: NoteFile) => {
    setContent(from.content);
    setSavedContent(from.content);
    setSavedVersion(from.version);
    setFormat({ eol: from.eol, bom: from.bom, encoding: from.encoding });
  }, []);
  const changedOnDisk =
    file !== undefined &&
    (savedContent !== file.content ||
      format.eol !== file.eol ||
      format.bom !== file.bom ||
      format.encoding !== file.encoding);
  // A draft is shown for a file that is gone too, or can't be read now: the text is all there is of it.
  if (loadedKey !== key && draftRead && (file || doc.isNew || (isError && found))) {
    setLoadedKey(key);
    if (file) load(file);
    const text = found && file?.encoding !== null ? found.text : (file?.content ?? "");
    if (found && file?.encoding !== null) {
      setContent(text);
      // Saving goes from the version the text was written on, so a file changed since is asked about.
      if (found.version !== null) setSavedVersion(found.version);
    }
    setCaret(startOfLine(text, doc.line ?? 1));
  } else if (file && changedOnDisk && content === savedContent) load(file);

  const dirty = content !== savedContent;
  // A picker opened before the file stopped being UTF-8 can still change the box.
  const unsaved = dirty && !readOnly;
  const { ask: askConflict, dialog: conflictDialog } = useFileConflict();

  /** The text is saved or given up: its draft goes, and one that waits is not written. */
  const dropDraft = useCallback(() => {
    draftedRef.current = { text: null, pending: false };
    if (draftOf) keeper.drop(draftOf);
  }, [draftOf, keeper]);
  useEffect(() => {
    if (loadedKey !== key || !draftOf) return;
    const drafted = draftedRef.current;
    if (!unsaved) {
      if (drafted.pending || drafted.text !== null) dropDraft();
      return;
    }
    if (content === drafted.text && !drafted.pending) return;
    drafted.pending = true;
    keeper.changed(draftOf, () => {
      draftedRef.current = { text: content, pending: false };
      return { text: content, version: savedVersion, name: fileName(path) };
    });
  }, [content, unsaved, savedVersion, draftOf, dropDraft, keeper, loadedKey, key, path]);

  const pos = caretPosition(content, caret);
  useEffect(() => {
    if (loadedKey === key) keepWindowState(system.window, keptDoc(doc, pos.line));
  }, [loadedKey, key, doc, pos.line, system]);

  // The box starts at the line the window was on, which only the DOM can do.
  const startCaretRef = useRef(true);
  useEffect(() => {
    const el = textRef.current;
    if (!el || loadedKey !== key || !startCaretRef.current) return;
    startCaretRef.current = false;
    if (caret === 0) return;
    el.setSelectionRange(caret, caret);
    const lines = el.value.split("\n").length;
    el.scrollTop = ((pos.line - 1) / lines) * el.scrollHeight - el.clientHeight / 2;
  }, [loadedKey, key, caret, pos.line]);

  /** Puts the cedilla letters in the box, with the caret where it was. */
  const showOldLetters = useCallback(() => {
    const el = textRef.current;
    if (!el || toOldLetters(el.value) === el.value) return;
    const { selectionStart, selectionEnd } = el;
    setContent(toOldLetters);
    requestAnimationFrame(() => el.setSelectionRange(selectionStart, selectionEnd));
  }, []);

  /** Resolves true when nothing in the box is unsaved any more. */
  const save = useCallback(async () => {
    if (!dirty) return true;
    if (format.encoding === null || updateMutation.isPending) return false;
    const { encoding } = format;
    const snapshot = content;
    const name = fileName(path, "note");
    setError(null);
    if (doc.isNew && savedVersion === null) {
      const choice = await system.fs.pickSave({
        title: "Save as",
        suggestedName: name,
        startIn: { root, path: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "" },
      });
      if (!choice) return false;
      const placed = {
        root: choice.root === "notes" ? "notes" : "home",
        path: choice.path,
      } as const;
      try {
        const written = await updateMutation.mutateAsync({
          ...placed,
          content: snapshot,
          eol: format.eol,
          bom: format.bom,
          // A new file, or a copy of one: UTF-8 whatever it came from.
          encoding: "utf-8",
        });
        // The note was left during the save, and the window may show another file by now.
        if (useNotepadStore.getState().editorMap[windowId] !== doc) return false;
        dropDraft();
        keeper.drop(placed);
        system.fs.recordRecent(placed.root, placed.path);
        setSavedContent(snapshot);
        setSavedVersion(written.version);
        // The box holds this file already, with what was typed during the save.
        setLoadedKey(`${placed.root}:${placed.path}`);
        useNotepadStore.getState().setEditor(windowId, placed);
        return true;
      } catch (err) {
        setError(reportFileFailure(system, "save", err, { noun: "note", name }));
        return false;
      }
    }
    const write = async (expected: string | undefined) => {
      const { eol, bom } = format;
      const written = await updateMutation.mutateAsync({
        root,
        path,
        content: snapshot,
        eol,
        bom,
        encoding,
        expected,
      });
      // An old file holds ș and ț with a cedilla, and the box shows what the file holds.
      if (written.encoding === "windows-1250") showOldLetters();
      dropDraft();
      setSavedContent(written.content);
      setSavedVersion(written.version);
      setFormat({ eol, bom, encoding: written.encoding });
      if (written.missing !== null)
        system.notify({ title: name, body: savedAsUtf8Notice(written.missing), level: "info" });
    };
    try {
      try {
        await write(savedVersion ?? undefined);
      } catch (err) {
        if (!(err instanceof FileConflictError)) throw err;
        const choice = await askConflict(name);
        if (choice === "cancel") return false;
        if (choice === "overwrite") await write(undefined);
        if (choice === "reload") {
          const { data: fresh } = await refetch({ throwOnError: true });
          if (fresh) load(fresh);
        }
      }
      return true;
    } catch (err) {
      setError(reportFileFailure(system, "save", err, { noun: "note", name }));
      return false;
    }
  }, [
    dirty,
    updateMutation,
    content,
    root,
    path,
    system,
    savedVersion,
    askConflict,
    refetch,
    doc,
    windowId,
    format,
    readOnly,
    load,
    showOldLetters,
    dropDraft,
    keeper,
  ]);

  const saveOnly = useCallback(async () => {
    await save();
  }, [save]);
  const unsavedDialog = useUnsavedGuard(unsaved, fileName(path, "note"), saveOnly);

  // The back arrow leaves the file, not the window, so the close guard above never
  // hears of it. It asks the same question itself.
  const [leaving, setLeaving] = useState<"no" | "asking" | "saving">("no");
  const leave = () => {
    if (unsaved) setLeaving("asking");
    else onBack();
  };
  const discardAndLeave = () => {
    dropDraft();
    onBack();
  };
  const saveAndLeave = async () => {
    setLeaving("saving");
    const saved = await save();
    setLeaving("no");
    if (saved) onBack();
  };

  useSaveHotkey(saveOnly);

  const matches = findMatches(content, query, caseSensitive);
  const current = matches[matchIndex] ?? null;

  const select = useCallback((match: { start: number; end: number } | null) => {
    const el = textRef.current;
    if (!el || !match) return;
    el.focus();
    el.setSelectionRange(match.start, match.end);
    setCaret(match.end);
  }, []);

  const step = useCallback(
    (direction: 1 | -1) => {
      if (matches.length === 0) return;
      const from = textRef.current?.selectionStart ?? caret;
      const next =
        current && direction === 1
          ? (matchIndex + 1) % matches.length
          : current && direction === -1
            ? (matchIndex - 1 + matches.length) % matches.length
            : matchIndexFrom(matches, from, direction);
      setMatchIndex(next);
      select(matches[next]);
    },
    [matches, current, matchIndex, caret, select],
  );

  const applyEdit = useCallback(
    (nextText: string, caretTo: number, caretEnd = caretTo) => {
      if (readOnly) return;
      const el = textRef.current;
      if (!el) {
        setContent(nextText);
        setCaret(caretTo);
        return;
      }
      const edit = minimalEdit(el.value, nextText);
      el.focus();
      el.setSelectionRange(edit.start, edit.end);
      const handled = (() => {
        try {
          return edit.insert === ""
            ? document.execCommand("delete")
            : document.execCommand("insertText", false, edit.insert);
        } catch {
          return false;
        }
      })();
      if (!handled) setContent(nextText);
      requestAnimationFrame(() => {
        el.setSelectionRange(caretTo, caretEnd);
        setCaret(caretTo);
      });
    },
    [readOnly],
  );

  const docDir = dirOf(path);
  // Where the note is now. The first save of a new one can end while a picker is open.
  const placeRef = useRef({ root, path });
  useEffect(() => {
    placeRef.current = { root, path };
  }, [root, path]);
  const showEditor = mode === "edit" || mode === "split";
  const showPreview = mode === "preview" || mode === "split";
  const showOutline = markdown && settings.outlineOpen;
  const syncing = markdown && settings.syncScroll && mode === "split";
  const headings = useMemo(
    () => (showPreview || showOutline ? parseHeadings(content) : []),
    [content, showPreview, showOutline],
  );
  const lineTops = useLineTops(editorEl, content, syncing);
  useScrollSync({ editor: editorEl, preview: previewEl, lineTops, enabled: syncing });

  const applyFormatting = useCallback(
    (kind: FormatKind) => {
      const el = textRef.current;
      if (!el) return;
      const next = applyFormat(kind, el.value, { start: el.selectionStart, end: el.selectionEnd });
      applyEdit(next.text, next.start, next.end);
    },
    [applyEdit],
  );

  const insertAtCaret = useCallback(
    (snippet: string) => {
      const el = textRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const at = start + snippet.length;
      applyEdit(el.value.slice(0, start) + snippet + el.value.slice(end), at);
    },
    [applyEdit],
  );

  const readDirectory = useCallback(
    async (dirRoot: string, dirPath: string) => {
      const res = await system.http.get<FsEntry[]>("/files", {
        params: { root: dirRoot, path: dirPath },
      });
      return {
        names: res.data.map((entry) => entry.name),
        hasAssets: res.data.some((entry) => entry.type === "directory" && entry.name === "assets"),
      };
    },
    [system],
  );

  const addToAssets = useCallback(
    async (bytes: ArrayBuffer, base: string, ext: string) => {
      const { root, path } = placeRef.current;
      const dir = assetDir(dirOf(path));
      let taken: string[];
      try {
        taken = (await readDirectory(root, dir)).names;
      } catch (err) {
        if (statusOf(err) === 404) taken = [];
        else if (statusOf(err) === 403) return null;
        else throw err;
      }
      for (let tries = 0; tries < 5; tries++) {
        const target = `${dir}/${uniqueName(taken, base, ext)}`;
        try {
          await system.fs.upload(root, target, bytes, fileName(target));
          return { root, path: target };
        } catch (err) {
          if (err instanceof FileConflictError) {
            taken = [...taken, fileName(target)];
            continue;
          }
          if (statusOf(err) === 403) return null;
          throw err;
        }
      }
      return null;
    },
    [readDirectory, system],
  );

  const otherRoot = useCallback(() => {
    system.notify({
      title: "Could not add the image",
      body: "Save it in the same place as the document. A link can't reach another root.",
      level: "error",
    });
  }, [system]);

  const saveInDialog = useCallback(
    async (bytes: ArrayBuffer, base: string, ext: string) => {
      const { root, path } = placeRef.current;
      const docDir = dirOf(path);
      const here = await readDirectory(root, docDir).catch(() => null);
      const targetDir = here?.hasAssets ? assetDir(docDir) : docDir;
      const taken =
        targetDir === docDir
          ? (here?.names ?? [])
          : await readDirectory(root, targetDir).then(
              (d) => d.names,
              () => [],
            );
      const choice = await system.fs.pickSave({
        title: "Save the image",
        suggestedName: uniqueName(taken, base, ext),
        startIn: { root, path: targetDir },
      });
      if (!choice) return null;
      if (choice.root !== placeRef.current.root) {
        otherRoot();
        return null;
      }
      await system.fs.upload(choice.root, choice.path, bytes, fileName(choice.path));
      return { root: choice.root, path: choice.path };
    },
    [readDirectory, system, otherRoot],
  );

  const attachImageBytes = useCallback(
    async (bytes: ArrayBuffer, suggestedName: string, mime: string) => {
      setImageBusy(true);
      try {
        const base = safeBaseName(suggestedName);
        const ext = extensionForMime(mime);
        const target = (await addToAssets(bytes, base, ext)) ?? (await saveInDialog(bytes, base, ext));
        if (target === null) return;
        const place = placeRef.current;
        if (target.root !== place.root) return otherRoot();
        insertAtCaret(imageMarkdown(base, relativeFrom(dirOf(place.path), target.path)));
        system.notify({
          title: "Image added",
          body: `Written to ${target.path} and linked from the document.`,
          level: "success",
        });
      } catch (err) {
        const tooLarge = err instanceof UploadTooLargeError;
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
        if (!tooLarge) console.error("[notepad] failed to attach image", err);
        system.notify({
          title: "Could not add the image",
          body: tooLarge
            ? "The image is larger than the upload limit."
            : "Writing the file next to the document failed.",
          level: "error",
        });
      } finally {
        setImageBusy(false);
      }
    },
    [addToAssets, insertAtCaret, otherRoot, saveInDialog, system],
  );

  const attachImageFile = useCallback(
    async (file: File) => attachImageBytes(await file.arrayBuffer(), file.name, file.type),
    [attachImageBytes],
  );

  const insertExistingImage = useCallback(async () => {
    const choice = await system.fs.pickOpen({
      title: "Insert an image",
      extensions: [...IMAGE_EXTENSIONS],
    });
    if (!choice) return;
    const place = placeRef.current;
    if (choice.root === place.root) {
      insertAtCaret(imageMarkdown(safeBaseName(fileName(choice.path)), relativeFrom(dirOf(place.path), choice.path)));
      return;
    }
    setImageBusy(true);
    try {
      const bytes = await system.fs.read(choice.root, choice.path);
      const chosenName = fileName(choice.path);
      const extension = chosenName.includes(".") ? (chosenName.split(".").pop() ?? "png") : "png";
      await attachImageBytes(bytes, chosenName, `image/${extension === "jpg" ? "jpeg" : extension}`);
    } finally {
      setImageBusy(false);
    }
  }, [attachImageBytes, insertAtCaret, system]);

  const goToHeading = useCallback(
    (line: number, offset: number) => {
      const el = textRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(offset, offset);
        setCaret(offset);
        if (lineTops.length >= line) el.scrollTo({ top: lineTops[line - 1] });
      }
      previewEl?.querySelector<HTMLElement>(`[data-src-line="${line}"]`)?.scrollIntoView({
        block: "start",
      });
    },
    [lineTops, previewEl],
  );

  const toggleTaskLine = useCallback(
    (line: number) => {
      const next = toggleTaskAtLine(content, line);
      if (next === content) return;
      const el = textRef.current;
      applyEdit(next, el?.selectionStart ?? caret, el?.selectionEnd ?? caret);
    },
    [applyEdit, caret, content],
  );

  const openRelative = useCallback(
    (target: string) => {
      const opener = linkTarget(system.intents.associations, target);
      if (opener.kind === "markdown") {
        system.intents.openApp("notepad", { openPath: target, root });
        return;
      }
      if (opener.kind === "app") {
        system.intents.openApp(opener.appId, { openPath: target, root });
        return;
      }
      system.notify({
        title: "Cannot open this link",
        body: `Nothing in the system claims ${baseName(target)}.`,
        level: "info",
      });
    },
    [root, system],
  );

  const doReplaceOne = useCallback(() => {
    if (!current) return;
    const out = replaceRange(content, current, replacement);
    applyEdit(out.text, out.caret);
    setMatchIndex(0);
  }, [current, content, replacement, applyEdit]);

  const doReplaceAll = useCallback(() => {
    const out = replaceAll(content, query, replacement, caseSensitive);
    if (out.count === 0) return;
    applyEdit(out.text, Math.min(caret, out.text.length));
    setMatchIndex(0);
    system.notify({
      title: "Replaced",
      body: `${out.count} occurrence${out.count === 1 ? "" : "s"} of “${query}”`,
      level: "info",
    });
  }, [content, query, replacement, caseSensitive, caret, applyEdit, system]);

  const openFind = useCallback((withReplace: boolean) => {
    setFindOpen(true);
    if (withReplace) setShowReplace(true);
    const el = textRef.current;
    if (el && el.selectionEnd > el.selectionStart) {
      setQuery(el.value.slice(el.selectionStart, el.selectionEnd));
      setMatchIndex(0);
    }
    requestAnimationFrame(() => findInputRef.current?.select());
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === "f") {
      e.preventDefault();
      openFind(false);
    }
    if (k === "h") {
      e.preventDefault();
      openFind(true);
    }
  }

  const syncCaret = () => setCaret(textRef.current?.selectionStart ?? 0);

  const stats = textStats(content);

  if (isLoading || !draftRead) {
    return (
      <div className="text-on-surface-variant text-control flex h-full items-center justify-center gap-2 p-4">
        <Loader2 size={14} className="motion-safe:animate-spin" /> Loading…
      </div>
    );
  }
  // A later read that fails must not take the editor, and the text in it, away.
  if (isError && !file && !doc.isNew && loadedKey !== key) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
        <span className="text-error font-content text-control">Could not open this file.</span>
        <Button variant="default" size="sm" onClick={onBack}>
          Back
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest flex h-full flex-col overflow-hidden" onKeyDown={handleKeyDown}>
      <div className="border-outline-variant bg-surface-container-low flex h-10 shrink-0 items-center justify-between border-b px-3 py-1 [@media(hover:none)_and_(pointer:coarse)]:h-auto [@media(hover:none)_and_(pointer:coarse)]:flex-wrap">
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={leave}
            className="hover:bg-surface-container-high focus-visible:ring-primary p-1 outline-none focus-visible:ring-2 focus-visible:ring-inset"
            title="Close this file"
          >
            <ArrowLeft size={16} />
          </button>
          <span className="text-control truncate font-semibold" title={`${root}:/${path}`}>
            {fileName(path, "note")}
            {unsaved && " •"}
          </span>
          <span className="rounded-small border-outline-variant text-on-surface-variant text-label shrink-0 border px-1 font-semibold tracking-wider uppercase">
            {root}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="primary"
            size="sm"
            className="flex h-6 items-center gap-1 px-2"
            disabled={!unsaved || updateMutation.isPending}
            onClick={() => void saveOnly()}
          >
            {updateMutation.isPending ? <Loader2 size={11} className="motion-safe:animate-spin" /> : <Save size={11} />}
            Save
          </Button>
          <RadioGroup<ViewMode>
            aria-label="View"
            value={mode}
            onValueChange={setMode}
            className="border-outline-variant rounded-control flex items-center overflow-hidden border"
          >
            {VIEW_MODE_OPTIONS.filter((option) => markdown || option.mode !== "split").map((option) => (
              <Tooltip key={option.mode} content={option.label}>
                <Radio
                  value={option.mode}
                  aria-label={option.label}
                  className={({ checked }) =>
                    cn(
                      "focus-visible:ring-primary flex items-center p-1.5 focus-visible:ring-2 focus-visible:ring-inset",
                      checked
                        ? "bg-primary-container text-on-primary-container"
                        : "text-on-surface hover:bg-surface-container-high",
                    )
                  }
                >
                  <option.icon size={14} />
                </Radio>
              </Tooltip>
            ))}
          </RadioGroup>
          {markdown && (
            <Tooltip content={settings.outlineOpen ? "Hide outline" : "Show outline"}>
              <Toggle
                aria-label="Outline"
                pressed={settings.outlineOpen}
                onPressedChange={(outlineOpen) => update({ outlineOpen })}
                className={cn(
                  "focus-visible:ring-primary rounded-control p-1.5 focus-visible:ring-2 focus-visible:ring-inset",
                  settings.outlineOpen
                    ? "bg-primary-container text-on-primary-container"
                    : "text-on-surface hover:bg-surface-container-high",
                )}
              >
                <PanelLeft size={14} />
              </Toggle>
            </Tooltip>
          )}
          {markdown && mode === "split" && (
            <Tooltip content={settings.syncScroll ? "Scroll sync is on" : "Scroll sync is off"}>
              <Toggle
                aria-label="Sync scrolling"
                pressed={settings.syncScroll}
                onPressedChange={(syncScroll) => update({ syncScroll })}
                className={cn(
                  "focus-visible:ring-primary rounded-control p-1.5 focus-visible:ring-2 focus-visible:ring-inset",
                  settings.syncScroll
                    ? "bg-primary-container text-on-primary-container"
                    : "text-on-surface hover:bg-surface-container-high",
                )}
              >
                {settings.syncScroll ? <Link2 size={14} /> : <Unlink2 size={14} />}
              </Toggle>
            </Tooltip>
          )}
        </div>
      </div>

      {findOpen && (
        <FindBar
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setMatchIndex(0);
          }}
          replacement={replacement}
          onReplacementChange={setReplacement}
          caseSensitive={caseSensitive}
          onToggleCase={() => {
            setCaseSensitive((v) => !v);
            setMatchIndex(0);
          }}
          showReplace={showReplace && !readOnly}
          readOnly={readOnly}
          onToggleReplace={() => setShowReplace((v) => !v)}
          matchCount={matches.length}
          currentMatch={matches.length === 0 ? 0 : matchIndex + 1}
          onNext={() => step(1)}
          onPrevious={() => step(-1)}
          onReplaceOne={doReplaceOne}
          onReplaceAll={doReplaceAll}
          onClose={() => {
            setFindOpen(false);
            setShowReplace(false);
            textRef.current?.focus();
          }}
          inputRef={findInputRef}
        />
      )}

      {error && (
        <div className="border-outline-variant bg-surface-container-low border-b px-3 py-1">
          <span className="font-ui text-error text-label">{error}</span>
        </div>
      )}

      {readOnly && (
        <div className="border-outline-variant bg-surface-container-low border-b px-3 py-1">
          <span className="font-ui text-on-surface text-label">
            This file isn't UTF-8 text. You can read it here, but saving would damage it.
          </span>
        </div>
      )}

      {markdown && showEditor && (
        <FormatToolbar
          onApply={applyFormatting}
          onInsertImage={() => void insertExistingImage()}
          imageBusy={imageBusy}
          disabled={!editorEl || readOnly}
        />
      )}

      <div ref={attachPanes} className="relative flex min-h-0 flex-1 overflow-hidden">
        {showOutline && (
          <Outline
            headings={headings}
            activeLine={pos.line}
            onSelect={(heading) => goToHeading(heading.line, heading.offset)}
          />
        )}

        <div
          className={cn("min-h-0 min-w-0", !showEditor && "hidden")}
          style={{ flex: `${showPreview ? settings.splitRatio : 1} 1 0%` }}
        >
          <textarea
            ref={attachEditor}
            className={cn(
              "focus-visible:ring-primary text-body h-full w-full resize-none bg-transparent p-4 font-mono outline-none focus-visible:ring-2 focus-visible:ring-inset",
              wrap ? "whitespace-pre-wrap" : "overflow-x-auto whitespace-pre",
            )}
            value={content}
            readOnly={readOnly}
            onChange={(e) => {
              setContent(e.target.value);
              setCaret(e.target.selectionStart);
            }}
            onKeyDown={(e) => {
              if (!markdown || !(e.ctrlKey || e.metaKey) || e.altKey) return;
              const kind = keyToFormat(e);
              if (!kind) return;
              e.preventDefault();
              e.stopPropagation();
              applyFormatting(kind);
            }}
            onKeyUp={syncCaret}
            onClick={syncCaret}
            onSelect={syncCaret}
            onPaste={(e) => {
              if (!markdown || readOnly) return;
              const image = [...e.clipboardData.items].find((item) => item.type.startsWith("image/"));
              const file = image?.getAsFile();
              if (!file) return;
              e.preventDefault();
              void attachImageFile(file);
            }}
            onDragOver={(e) => {
              if (markdown && e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!markdown) return;
              const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
              if (!file) return;
              e.preventDefault();
              if (!readOnly) void attachImageFile(file);
            }}
            placeholder="Type here. Ctrl+S saves, Ctrl+F finds."
            spellCheck={false}
            wrap={wrap ? "soft" : "off"}
          />
        </div>

        {showEditor && showPreview && (
          <SplitDivider
            ratio={settings.splitRatio}
            containerWidth={paneBox.width}
            onDrag={dragRatio}
            onCommit={commitRatio}
          />
        )}

        {showPreview && (
          <div className="min-h-0 min-w-0" style={{ flex: `${showEditor ? 1 - settings.splitRatio : 1} 1 0%` }}>
            <ScrollArea className="h-full" viewportRef={attachPreview}>
              <Suspense fallback={null}>
                <MarkdownPreview
                  text={content}
                  root={root}
                  docDir={docDir}
                  headings={headings}
                  onToggleTaskLine={toggleTaskLine}
                  onOpenRelative={openRelative}
                />
              </Suspense>
            </ScrollArea>
          </div>
        )}
      </div>

      <div className="border-outline-variant bg-surface-container-low text-on-surface-variant text-label flex h-6 shrink-0 items-center gap-3 border-t px-3 font-mono">
        <span className="tabular-nums">
          Ln {pos.line}, Col {pos.column}
        </span>
        <span className="tabular-nums">{stats.lines} lines</span>
        <span className="tabular-nums">{stats.words} words</span>
        <span className="tabular-nums">{stats.chars} chars</span>
        <div className="flex-1" />
        <Toggle
          pressed={wrap}
          onPressedChange={setWrap}
          aria-label="Word wrap"
          title={wrap ? "Word wrap on" : "Word wrap off"}
          className={cn(
            "focus-visible:ring-primary flex items-center gap-1 px-1 focus-visible:ring-2 focus-visible:ring-inset",
            wrap ? "text-on-surface" : "text-on-surface-variant",
          )}
        >
          <WrapText size={11} />
          wrap {wrap ? "on" : "off"}
        </Toggle>
      </div>

      {unsavedDialog}
      <UnsavedChangesDialog
        open={leaving !== "no"}
        name={fileName(path, "note")}
        onSave={() => void saveAndLeave()}
        saving={leaving === "saving"}
        onDiscard={discardAndLeave}
        onCancel={() => setLeaving("no")}
      />
      {conflictDialog}
    </div>
  );
}
