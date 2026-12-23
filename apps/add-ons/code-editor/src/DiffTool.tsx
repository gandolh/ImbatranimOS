import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Columns2, FileDiff, Loader2, Rows2, Save, WrapText } from "lucide-react";
import { DiffEditor } from "@monaco-editor/react";
import type * as monaco from "monaco-editor";
import {
  Button,
  Tooltip,
  fileName,
  reportFileFailure,
  reportFileRefusal,
  useConfirm,
  useFileDialog,
  useSaveHotkey,
  useSystem,
  Toggle,
  useUnsavedGuard,
  BOM,
  decodeFileText,
  encodeFileText,
  savedAsUtf8Notice,
  toOldLetters,
  type FileEncoding,
} from "@imbatranim/ui";
import "./monacoSetup";
import { useOsMonacoTheme } from "./lib/useOsMonacoTheme";
import { languageForPath } from "./language";
import { NotUtf8Line } from "./components/NotUtf8Line";

const MAX_DIFF_BYTES = 5 * 1024 * 1024;

type Side = {
  root: string;
  path: string;
  /** Without the byte order mark, which Monaco would not keep. */
  text: string;
  bom: boolean;
  /** How the bytes on disk are read and written; null for a file that must not be saved. */
  encoding: FileEncoding | null;
  label?: string;
  /** Counts the files chosen, so that the one shown is told from one chosen since. */
  load?: number;
};

type DiffIntent = {
  leftRoot?: string;
  leftPath?: string;
  rightRoot?: string;
  rightPath?: string;
  leftText?: string;
  leftLabel?: string;
};

const discardQuestion = (name: string) => ({
  title: "Unsaved changes",
  message: `"${name}" has unsaved changes. Choose another file without saving?`,
  confirmLabel: "Discard",
  destructive: true,
});

function looksBinary(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, 8192);
  return head.includes(0);
}

export function DiffTool({ windowId: _windowId }: { windowId: string }) {
  const system = useSystem();
  const [left, setLeft] = useState<Side | null>(null);
  const [right, setRight] = useState<Side | null>(null);
  const [loading, setLoading] = useState(false);
  const [sideBySide, setSideBySide] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [dirty, setDirty] = useState(false);
  const editorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  /** The right file shown: its text on disk, and what a question about it needs. */
  const savedRef = useRef<{ load?: number; text: string; name: string; encoding: FileEncoding | null }>({
    text: "",
    name: "",
    encoding: "utf-8",
  });
  const loadsRef = useRef(0);
  /** The last read begun for each side, and how many reads have not ended. */
  const readsRef = useRef({ left: 0, right: 0, pending: 0 });

  const { openFile } = useFileDialog();
  const { confirm, confirmDialog } = useConfirm();

  const loadSide = useCallback(
    /** `given` is the unsaved text that "Discard" was already answered for. */
    async (which: "left" | "right", root: string, path: string, given?: string) => {
      const read = ++readsRef.current[which];
      const dropped = () => readsRef.current[which] !== read;
      readsRef.current.pending += 1;
      setLoading(true);
      try {
        const bytes = new Uint8Array(await system.fs.read(root, path));
        if (dropped()) return;
        if (bytes.byteLength > MAX_DIFF_BYTES) {
          reportFileRefusal(
            system,
            `over 5 MB. The diff holds both files in memory whole, so use the terminal's diff for something this size`,
            { name: fileName(path) },
          );
          return;
        }
        if (looksBinary(bytes)) {
          reportFileRefusal(system, `looks binary. A text diff of it would be garbage rather than a comparison`, {
            name: fileName(path),
          });
          return;
        }
        // Asked of the editor: what was typed during the read is not in this function's state.
        const shown = which === "right" ? editorRef.current?.getModifiedEditor().getValue() : undefined;
        const { name, text: onDisk, encoding: before } = savedRef.current;
        if (shown !== undefined && before !== null && shown !== onDisk && shown !== given) {
          const discard = await confirm(discardQuestion(name));
          if (!discard || dropped()) return;
        }
        const { text, encoding } = decodeFileText(bytes);
        const bom = text.startsWith(BOM);
        const side: Side = { root, path, text: bom ? text.slice(1) : text, bom, encoding, load: ++loadsRef.current };
        if (which === "left") setLeft(side);
        else {
          setRight(side);
          savedRef.current = { load: side.load, text: side.text, name: fileName(path), encoding };
          setDirty(false);
        }
        system.fs.recordRecent(root, path);
      } catch (err) {
        if (!dropped()) reportFileFailure(system, "open", err, { noun: "file", name: fileName(path) });
      } finally {
        readsRef.current.pending -= 1;
        setLoading(readsRef.current.pending > 0);
      }
    },
    [system, confirm],
  );

  const consumedRef = useRef(false);
  useEffect(() => {
    if (consumedRef.current) return;
    consumedRef.current = true;
    const intent = system.intents.consume<DiffIntent>();
    if (intent?.leftText !== undefined) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLeft({
        root: "",
        path: intent.leftLabel ?? "HEAD",
        text: intent.leftText,
        bom: false,
        encoding: "utf-8",
        label: intent.leftLabel ?? "HEAD",
      });
    } else if (intent?.leftPath && intent.leftRoot) void loadSide("left", intent.leftRoot, intent.leftPath);
    if (intent?.rightPath && intent.rightRoot) void loadSide("right", intent.rightRoot, intent.rightPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system]);

  // The editor turns a new file into an edit of the model it has, which keeps the line
  // breaks of the file before. Only a whole new value brings its own.
  useEffect(() => {
    const modified = editorRef.current?.getModifiedEditor();
    const model = modified?.getModel();
    if (!right || !modified || !model) return;
    model.setValue(right.text);
    savedRef.current = { ...savedRef.current, load: right.load, text: modified.getValue() };
    setDirty(false);
  }, [right]);

  useEffect(() => {
    return () => {
      editorRef.current?.setModel(null);
    };
  }, []);

  const readOnly = right?.encoding === null;
  // Monaco evens out mixed line breaks, which looks like a change to a side nobody can change.
  const unsaved = dirty && !readOnly;
  const rightName = right ? fileName(right.path) : "";

  const pick = useCallback(
    async (which: "left" | "right") => {
      let given: string | undefined;
      if (which === "right" && unsaved) {
        if (!(await confirm(discardQuestion(rightName)))) return;
        given = editorRef.current?.getModifiedEditor().getValue();
      }
      const choice = await openFile({
        title: which === "left" ? "Choose the left (original) file" : "Choose the right file",
      });
      if (choice) void loadSide(which, choice.root, choice.path, given);
    },
    [openFile, loadSide, unsaved, confirm, rightName],
  );

  const save = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || !right || right.encoding === null) return;
    const modified = editor.getModifiedEditor();
    const text = modified.getValue();
    // The file may have turned into UTF-8 at an earlier save.
    const current = savedRef.current;
    const encoding = (current.load === right.load ? current.encoding : null) ?? right.encoding;
    // Monaco evens out mixed line breaks, so an old file that nobody changed is not written.
    if (encoding === "windows-1250" && current.load === right.load && text === current.text) return;
    const out = encodeFileText(right.bom ? BOM + text : text, encoding);
    try {
      await system.fs.upload(right.root, right.path, out.bytes, fileName(right.path));
      // Another right file may be shown by now, and more may be typed.
      if (savedRef.current.load === right.load) {
        const written = out.encoding === "windows-1250" ? toOldLetters(text) : text;
        savedRef.current = { ...savedRef.current, text: written, encoding: out.encoding };
        const typed = modified.getValue();
        if (out.encoding === "windows-1250" && toOldLetters(typed) !== typed) {
          const viewState = modified.saveViewState();
          modified.getModel()?.setValue(toOldLetters(typed));
          if (viewState) modified.restoreViewState(viewState);
        }
        setDirty(modified.getValue() !== written);
      }
      system.notify(
        out.missing === null
          ? { title: "Saved", body: fileName(right.path), level: "info" }
          : { title: fileName(right.path), body: savedAsUtf8Notice(out.missing), level: "info" },
      );
    } catch (err) {
      reportFileFailure(system, "save", err, { noun: "file", name: fileName(right.path) });
    }
  }, [right, system]);

  useSaveHotkey(() => void save());
  const unsavedDialog = useUnsavedGuard(unsaved, right ? fileName(right.path) : "Diff", save);

  const theme = useOsMonacoTheme();

  const options = useMemo<monaco.editor.IDiffEditorConstructionOptions>(
    () => ({
      renderSideBySide: sideBySide,
      wordWrap: wordWrap ? "on" : "off",
      readOnly,
      originalEditable: false,
      minimap: { enabled: false },
      automaticLayout: true,
      scrollBeyondLastLine: false,
    }),
    [sideBySide, wordWrap, readOnly],
  );

  const handleMount = useCallback((editor: monaco.editor.IStandaloneDiffEditor) => {
    editorRef.current = editor;
    // Monaco evens out mixed line breaks as it makes the model, which nobody typed.
    savedRef.current = { ...savedRef.current, text: editor.getModifiedEditor().getValue() };
    editor.getModifiedEditor().onDidChangeModelContent(() => {
      setDirty(editor.getModifiedEditor().getValue() !== savedRef.current.text);
    });
  }, []);

  const ready = left !== null && right !== null;

  return (
    <div className="bg-surface flex h-full flex-col">
      <div className="border-outline-variant bg-surface-container-low flex flex-none flex-wrap items-center gap-1 border-b px-2 py-1">
        <Button size="sm" variant="ghost" className="max-w-56" onClick={() => void pick("left")}>
          <FileDiff size={12} />
          <span className="min-w-0 truncate">{left ? (left.label ?? fileName(left.path)) : "Choose left file…"}</span>
        </Button>
        <span className="font-ui text-on-surface-variant text-label">vs</span>
        <Button size="sm" variant="ghost" className="max-w-56" onClick={() => void pick("right")}>
          <FileDiff size={12} />
          <span className="min-w-0 truncate">
            {right ? fileName(right.path) + (unsaved ? " •" : "") : "Choose right file…"}
          </span>
        </Button>
        <div className="flex-1" />
        <Tooltip content={sideBySide ? "Inline view" : "Side-by-side view"}>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0"
            aria-label={sideBySide ? "Switch to inline view" : "Switch to side-by-side view"}
            onClick={() => setSideBySide((v) => !v)}
          >
            {sideBySide ? <Rows2 size={13} /> : <Columns2 size={13} />}
          </Button>
        </Tooltip>
        <Tooltip content={wordWrap ? "Unwrap long lines" : "Wrap long lines"}>
          <Toggle
            pressed={wordWrap}
            onPressedChange={setWordWrap}
            aria-label={wordWrap ? "Unwrap long lines" : "Wrap long lines"}
            render={<Button size="sm" variant="ghost" className="h-6 w-6 p-0" />}
          >
            <WrapText size={13} />
          </Toggle>
        </Tooltip>
        <Button size="sm" variant="primary" disabled={!unsaved} onClick={() => void save()}>
          <Save size={12} />
          Save right
        </Button>
      </div>

      {(left?.encoding === null || readOnly) && <NotUtf8Line />}

      <div className="relative min-h-0 flex-1">
        {ready ? (
          <DiffEditor
            theme={theme}
            options={options}
            original={left.text}
            modified={right.text}
            originalLanguage={languageForPath(left.path)}
            modifiedLanguage={languageForPath(right.path)}
            onMount={handleMount}
            keepCurrentOriginalModel={false}
            keepCurrentModifiedModel={false}
            loading={
              <div className="text-on-surface-variant font-ui text-control flex items-center gap-2">
                <Loader2 size={16} className="motion-safe:animate-spin" />
                Loading diff…
              </div>
            }
          />
        ) : (
          <div className="text-on-surface-variant flex h-full flex-col items-center justify-center gap-3">
            {loading ? (
              <>
                <Loader2 size={24} className="motion-safe:animate-spin" aria-hidden />
                <p className="font-ui text-control">Loading files…</p>
              </>
            ) : (
              <>
                <FileDiff size={40} strokeWidth={1} />
                <p className="font-ui text-control">
                  Choose two files to compare, or select two in the File Manager and pick “Compare”.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" onClick={() => void pick("left")}>
                    Left file…
                  </Button>
                  <Button size="sm" variant="default" onClick={() => void pick("right")}>
                    Right file…
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {unsavedDialog}
      {confirmDialog}
    </div>
  );
}
