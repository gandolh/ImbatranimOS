import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from "react";
import { isAxiosError } from "axios";
import { ArrowUp, File as FileIcon, Folder, HardDrive, History } from "lucide-react";
import { api } from "../../../lib/axios";
import { PHONE } from "../../../lib/phone";
import { useRecentFilesQuery } from "../../../lib/recentFiles";
import { useMedia } from "../../lib/useMedia";
import { iconThemeFolder, useAppearanceStore } from "../../store/appearanceStore";
import { themeIconUrl } from "../../../modules/linux-windows/themeIcon";
import { applySelect, modeFromEvent, nextAnchor, type SelectMode } from "@imbatranim/ui";
import { Button, useLongPress, useTouchOnly } from "@imbatranim/ui";
import { ThemeIcon, fileIconNames } from "@imbatranim/ui";
import { Checkbox } from "@imbatranim/ui";
import { ScrollArea } from "@imbatranim/ui";
import { useConfirm } from "@imbatranim/ui";
import { cn } from "@imbatranim/ui";

export type PickerEntry = {
  name: string;
  path: string;
  type: "file" | "directory";
  size: number;
  modifiedAt: string;
};

/**
 * The picture of a file or folder, as the list in Files draws it: 16 px from the chosen icon theme, and the dialog's
 * line icon with our own set, while the picture loads, and when the theme has none.
 */
function RowIcon({ type, path, dimmed = false }: { type: "file" | "directory"; path: string; dimmed?: boolean }) {
  const theme = useAppearanceStore(iconThemeFolder);
  const names = fileIconNames(type, path);
  const Line = type === "directory" ? Folder : FileIcon;
  return (
    <ThemeIcon
      url={theme === null ? null : themeIconUrl(theme, names, 16)}
      id={`${names.join()},16`}
      size={16}
      className={cn("max-w-none shrink-0 select-none", dimmed && "opacity-50")}
    >
      <Line size={12} strokeWidth={1.5} className="shrink-0" />
    </ThemeIcon>
  );
}

const ROOTS = [
  { id: "home", label: "Home" },
  { id: "notes", label: "Notes" },
];

type Choice = { root: string; path: string };

const keyOf = (c: Choice) => `${c.root}:${c.path}`;

/** What is chosen, by `keyOf`, and the file a range starts at. */
type Selection = { keys: ReadonlySet<string>; anchor: string | null };
/** A chosen row, in the colours the lists in Files have. */
const CHOSEN_ROW = "bg-primary-container text-on-primary-container";
const NOTHING: Selection = { keys: new Set(), anchor: null };

const UNREADABLE = "Could not read that folder.";

/** A path's parts, without the empty ones and `.`. What `..` leads to is the server's to say, except in {@link byNames}. */
const partsOf = (path: string) => path.split("/").filter((p) => p !== "" && p !== ".");

/** The parts with each `..` taking one away, by the names as the Up button does; at the top it takes none. */
function byNames(parts: string[]): string[] {
  const left: string[] = [];
  for (const part of parts) {
    if (part === "..") left.pop();
    else left.push(part);
  }
  return left;
}

type Start = { root: string; dir: string; entries: PickerEntry[] };

async function listFolder(root: string, path: string): Promise<PickerEntry[] | null> {
  try {
    const res = await api.get<PickerEntry[]>("/files", { params: { root, path } });
    return Array.isArray(res.data) ? res.data : null;
  } catch {
    return null;
  }
}

async function resolveStart(start: { root: string; path: string }): Promise<Start | null> {
  if (!ROOTS.some((r) => r.id === start.root)) return null;
  const parts = partsOf(start.path);
  if (parts.includes("..")) return null;
  const path = parts.join("/");
  const folder = await listFolder(start.root, path);
  if (folder) return { root: start.root, dir: path, entries: folder };
  if (parts.length === 0) return null;
  const parent = parts.slice(0, -1).join("/");
  const name = parts[parts.length - 1];
  const siblings = await listFolder(start.root, parent);
  if (siblings?.some((e) => e.type === "file" && e.name === name)) {
    return { root: start.root, dir: parent, entries: siblings };
  }
  return null;
}

/**
 * Browse the container's own filesystem and choose a file.
 *
 * Deliberately NOT `<input type="file">`: that reads the *host* machine, and
 * "the computer is the container" — an Open dialog that browses the user's
 * laptop instead of the OS's home directory would be actively wrong here.
 *
 * Everything it renders comes from the authed `/files` endpoint, so it cannot
 * show or reach anything outside the FS jail.
 */
export function FilePicker({
  extensions,
  onPick,
  mode = "open",
  multiple = false,
  suggestedName,
  startIn,
}: {
  /** Preferred extensions, lowercase and without the dot. A hint, not a jail. */
  extensions?: string[];
  /** The chosen file or folder, or with `multiple` one file and more. */
  onPick: (choices: Choice[]) => void;
  /**
   * `directory` picks the folder currently browsed rather than a file — files
   * still render (so the user can see what is in there) but are inert.
   */
  mode?: "open" | "save" | "directory";
  /**
   * Several files at once, in the `open` mode: a click chooses as in Files, with Ctrl and Shift, and the button opens
   * what is chosen. On a touch screen a tap opens and a long press chooses, as in Files; from then on a tap adds a file
   * or takes it out.
   */
  multiple?: boolean;
  suggestedName?: string;
  /** The folder to open in, or a file in it; see {@link resolveStart}. */
  startIn?: { root: string; path: string };
}) {
  const [root, setRoot] = useState("home");
  const [dir, setDir] = useState("");
  const [starting, setStarting] = useState(Boolean(startIn));
  const preloaded = useRef<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [name, setName] = useState(suggestedName ?? "");
  const [showRecent, setShowRecent] = useState(false);
  const { data: recentFiles } = useRecentFilesQuery();
  const recent = useMemo(() => {
    const all = (recentFiles ?? []).filter((f) => f.kind !== "folder");
    if (!extensions || extensions.length === 0 || showAll) return all;
    return all.filter((f) => extensions.includes(f.path.split(".").pop()?.toLowerCase() ?? ""));
  }, [recentFiles, extensions, showAll]);
  const { confirm, confirmDialog } = useConfirm();
  const phone = useMedia(PHONE);
  const touch = useTouchOnly();
  const tall = touch ? "h-target min-w-target" : "";

  const location = `${root}::${dir}`;
  const [loaded, setLoaded] = useState<{
    location: string;
    entries: PickerEntry[];
    error: string | null;
  } | null>(null);
  const loading = loaded?.location !== location;
  const entries = loaded?.location === location ? loaded.entries : [];
  const [unseen, setUnseen] = useState(false);
  const error = unseen ? UNREADABLE : loaded?.location === location ? loaded.error : null;
  /** The folder that was typed and isn't there, as it was typed. */
  const [notThere, setNotThere] = useState<string | null>(null);
  const notThereId = useId();

  useEffect(() => {
    if (!startIn) return;
    let cancelled = false;
    void resolveStart(startIn).then((found) => {
      if (cancelled) return;
      if (found) {
        const at = `${found.root}::${found.dir}`;
        preloaded.current = at;
        setRoot(found.root);
        setDir(found.dir);
        setLoaded({ location: at, entries: found.entries, error: null });
      }
      setStarting(false);
    });
    return () => {
      cancelled = true;
    };
  }, [startIn]);

  useEffect(() => {
    if (starting) return;
    if (preloaded.current === location) {
      preloaded.current = null;
      return;
    }
    let cancelled = false;
    api
      .get<PickerEntry[]>("/files", { params: { root, path: dir } })
      .then((res) => {
        if (!cancelled) setLoaded({ location, entries: res.data, error: null });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ location, entries: [], error: UNREADABLE });
      });
    return () => {
      cancelled = true;
    };
  }, [location, root, dir, starting]);

  const visible = useMemo(() => {
    const filtered =
      !extensions || extensions.length === 0 || showAll || mode === "directory"
        ? entries
        : entries.filter(
            (e) => e.type === "directory" || extensions.includes(e.name.split(".").pop()?.toLowerCase() ?? ""),
          );
    return [...filtered].sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === "directory" ? -1 : 1,
    );
  }, [entries, extensions, showAll, mode]);

  const [selection, setSelection] = useState(NOTHING);
  const files: Choice[] = showRecent
    ? recent.map((f) => ({ root: f.root, path: f.path }))
    : visible.filter((e) => e.type === "file").map((e) => ({ root, path: e.path }));
  const chosen = multiple ? files.filter((f) => selection.keys.has(keyOf(f))) : [];
  const isChosen = (file: Choice) => multiple && selection.keys.has(keyOf(file));

  function choose(file: Choice, how: SelectMode) {
    const key = keyOf(file);
    const order = files.map(keyOf);
    setSelection(({ keys, anchor }) => ({
      keys: applySelect(keys, how, key, order, anchor),
      anchor: nextAnchor(how, key, anchor),
    }));
  }

  function pressFile(file: Choice, e: MouseEvent) {
    if (!multiple || (touch && chosen.length === 0)) onPick([file]);
    else choose(file, touch ? "toggle" : modeFromEvent(e));
  }

  const press = useLongPress<HTMLDivElement>(({ target }) => {
    const row = target instanceof Element ? target.closest<HTMLElement>("[data-file]") : null;
    const file = files.find((f) => keyOf(f) === row?.dataset.file);
    if (file && !isChosen(file)) choose(file, touch ? "toggle" : "replace");
  });

  /** What a file's row has where several can be chosen. */
  const fileRow = (file: Choice) =>
    multiple && {
      "data-file": keyOf(file),
      "aria-pressed": isChosen(file),
      onDoubleClick: () => {
        if (!touch) onPick([file]);
      },
    };

  /** The save that waits for its look at the folder. Another save, name or place takes it back, or the dialog's end. */
  const saving = useRef<symbol | null>(null);
  useEffect(
    () => () => {
      saving.current = null;
    },
    [],
  );

  function takeSaveBack() {
    saving.current = null;
    setUnseen(false);
    setNotThere(null);
  }

  function changeName(to: string) {
    takeSaveBack();
    setName(to);
  }

  function go(to: { root?: string; dir?: string; recent?: boolean }) {
    takeSaveBack();
    setSelection(NOTHING);
    setShowRecent(to.recent ?? false);
    if (to.root !== undefined) setRoot(to.root);
    if (to.dir !== undefined) setDir(to.dir);
  }

  function openTyped(folder: string) {
    go({ dir: folder });
    setName("");
  }

  async function handleSave() {
    const typed = name.trim();
    if (!typed) return;
    const parts = partsOf(typed);
    if (parts.length === 0) return openTyped(dir);
    // `..` at the end names a folder, as in a shell.
    const up = parts[parts.length - 1] === "..";
    const joined = [...partsOf(dir), ...parts];
    const target = up ? byNames(joined) : joined;
    if (target.length === 0) return openTyped("");
    const file = target[target.length - 1];
    const folder = target.slice(0, -1).join("/");

    takeSaveBack();
    const save = Symbol();
    saving.current = save;
    let there: PickerEntry | undefined;
    try {
      const res = await api.get<PickerEntry[]>("/files", { params: { root, path: folder } });
      there = res.data.find((e) => e.name === file);
    } catch (err) {
      const missing = isAxiosError(err) && err.response?.status === 404;
      if (!missing) {
        if (saving.current === save) setUnseen(true);
        return;
      }
    }
    if (saving.current !== save) return;

    if (there?.type === "directory") return openTyped(there.path);
    // A slash or `..` at the end can only mean a folder.
    if (up || /\/\.?$/.test(typed)) return setNotThere(typed.replace(/\/+\.?$/, ""));
    if (there) {
      const ok = await confirm({
        title: "Replace file?",
        message:
          parts.length === 1 ? (
            <>
              A file named <strong>{file}</strong> already exists in this folder. Replace it?
            </>
          ) : (
            <>
              A file already exists at <strong className="wrap-anywhere">{typed}</strong>. Replace it?
            </>
          ),
        confirmLabel: "Replace",
        destructive: true,
      });
      if (!ok) return;
    }
    onPick([{ root, path: folder ? `${folder}/${file}` : file }]);
  }

  return (
    <div
      data-file-picker=""
      data-layout={phone ? "phone" : "window"}
      data-touch={touch ? "true" : "false"}
      className={cn(
        "flex flex-col",
        phone
          ? "h-[calc(100dvh-16px-2*var(--k-dialog-inset,0px)-2px-57px-24px-4px)] w-[calc(100vw-16px-2px-24px)]"
          : cn("w-[520px]", touch ? "h-[max(340px,60dvh)]" : "h-[340px]"),
      )}
    >
      <div
        className={cn(
          "border-outline-variant bg-surface-container-low flex flex-none items-center gap-1 border-b px-2 py-1",
          phone && "flex-wrap",
        )}
      >
        {ROOTS.map((r) => (
          <Button
            key={r.id}
            size="sm"
            variant={r.id === root && !showRecent ? "selected" : "ghost"}
            className={cn("h-5 gap-1 px-1.5", touch && "h-target")}
            onClick={() => go({ root: r.id, dir: "" })}
          >
            <HardDrive size={11} />
            {r.label}
          </Button>
        ))}
        {mode === "open" && (
          <Button
            size="sm"
            variant={showRecent ? "selected" : "ghost"}
            className={cn("h-5 gap-1 px-1.5", touch && "h-target")}
            onClick={() => go({ recent: true })}
          >
            <History size={11} />
            Recent
          </Button>
        )}
        <div className="w-px" />
        <Button
          size="sm"
          variant="ghost"
          className={cn("h-5 w-5 p-0", touch && "h-target w-target")}
          aria-label="Up one folder"
          title="Up one folder"
          disabled={!dir}
          onClick={() => go({ dir: dir.split("/").slice(0, -1).join("/"), recent: showRecent })}
        >
          <ArrowUp size={11} />
        </Button>
        <span className={cn("font-ui text-on-surface-variant text-label min-w-0 truncate", phone && "basis-full")}>
          /{dir}
        </span>
      </div>

      <div className="min-h-0 flex-1" {...(multiple && press)}>
        <ScrollArea className="h-full w-full">
          {showRecent && mode === "open" ? (
            recent.length === 0 ? (
              <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
                <History size={32} strokeWidth={1} />
                <span className="font-ui text-control">Nothing opened recently</span>
              </div>
            ) : (
              recent.map((f) => (
                <button
                  key={`${f.root}:${f.path}`}
                  type="button"
                  className={cn(
                    "border-outline-variant flex w-full items-center gap-2 border-b px-2 py-1 text-left",
                    tall,
                    "focus-visible:ring-primary outline-none focus-visible:ring-2 focus-visible:ring-inset",
                    isChosen(f) ? CHOSEN_ROW : "hover:bg-surface-container-low",
                  )}
                  onClick={(e) => pressFile(f, e)}
                  {...fileRow(f)}
                >
                  <RowIcon type="file" path={f.path} />
                  <span
                    className={cn("font-ui text-control min-w-0 flex-1 truncate", !isChosen(f) && "text-on-surface")}
                  >
                    {f.path.split("/").pop() ?? f.path}
                  </span>
                  <span
                    className={cn(
                      "font-ui text-label min-w-0 shrink truncate",
                      !isChosen(f) && "text-on-surface-variant",
                    )}
                  >
                    {ROOTS.find((r) => r.id === f.root)?.label ?? f.root}/{f.path}
                  </span>
                </button>
              ))
            )
          ) : loading ? (
            <div className="text-on-surface-variant font-ui text-control p-4 text-center">Loading…</div>
          ) : error ? (
            <div className="text-error font-ui text-control p-4 text-center">{error}</div>
          ) : visible.length === 0 ? (
            <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
              <Folder size={32} strokeWidth={1} />
              <span className="font-ui text-control">Nothing here</span>
            </div>
          ) : (
            visible.map((e) => {
              const file = { root, path: e.path };
              const picked = e.type === "file" && isChosen(file);
              return (
                <button
                  key={e.path}
                  type="button"
                  disabled={mode === "directory" && e.type === "file"}
                  className={cn(
                    "border-outline-variant flex w-full items-center gap-2 border-b px-2 py-1 text-left",
                    tall,
                    "focus-visible:ring-primary outline-none focus-visible:ring-2 focus-visible:ring-inset",
                    mode === "directory" && e.type === "file"
                      ? "text-on-surface-variant/50 cursor-default"
                      : picked
                        ? CHOSEN_ROW
                        : "hover:bg-surface-container-low",
                  )}
                  onClick={(ev) => {
                    if (e.type === "directory") go({ dir: e.path });
                    else if (mode === "open") pressFile(file, ev);
                    else if (mode === "save") changeName(e.name);
                  }}
                  {...(e.type === "file" && fileRow(file))}
                >
                  <RowIcon type={e.type} path={e.path} dimmed={mode === "directory" && e.type === "file"} />
                  <span className={cn("font-ui text-control min-w-0 flex-1 truncate", !picked && "text-on-surface")}>
                    {e.name}
                  </span>
                </button>
              );
            })
          )}
        </ScrollArea>
      </div>

      <div
        className={cn(
          "border-outline-variant bg-surface-container-low flex flex-none items-center gap-2 border-t px-2 py-1",
          phone && "flex-wrap",
          notThere !== null && "flex-wrap gap-y-1",
        )}
      >
        {notThere !== null && (
          <p id={notThereId} role="alert" className="font-ui text-error text-control basis-full wrap-anywhere">
            There is no folder "{notThere}" here.
          </p>
        )}
        {extensions && extensions.length > 0 && mode !== "directory" && (
          <Checkbox
            label="All files"
            labelClassName={cn("font-ui text-on-surface-variant gap-1 text-label", touch && "h-target")}
            checked={showAll}
            onCheckedChange={setShowAll}
          />
        )}
        {mode === "directory" && (
          <span className="font-ui text-on-surface-variant text-label min-w-0 truncate">
            {ROOTS.find((r) => r.id === root)?.label ?? root}/{dir}
          </span>
        )}
        <div className="flex-1" />
        {mode === "directory" && (
          <Button size="sm" variant="primary" className={tall} onClick={() => onPick([{ root, path: dir }])}>
            Select this folder
          </Button>
        )}
        {multiple && (
          <Button
            size="sm"
            variant="primary"
            className={tall}
            disabled={chosen.length === 0}
            onClick={() => onPick(chosen)}
          >
            {chosen.length > 1 ? `Open ${chosen.length} files` : "Open"}
          </Button>
        )}
        {mode === "save" && (
          <>
            <input
              className={cn(
                "rounded-control border-outline-variant bg-surface-container-lowest font-ui text-on-surface focus-visible:ring-primary text-control min-w-0 flex-1 border px-1.5 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset",
                tall,
                phone && "min-w-40",
              )}
              value={name}
              placeholder="File name"
              aria-label="File name"
              aria-describedby={notThere === null ? undefined : notThereId}
              onChange={(ev) => changeName(ev.target.value)}
            />
            <Button
              size="sm"
              variant="primary"
              className={tall}
              disabled={!name.trim()}
              onClick={() => void handleSave()}
            >
              Save
            </Button>
          </>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
