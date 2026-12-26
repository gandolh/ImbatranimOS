import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  FolderPlus,
  Clipboard,
  Upload,
  Trash2,
  RefreshCw,
  X,
  PanelRight,
  PanelRightClose,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Lock,
  PackageOpen,
  EllipsisVertical,
  FolderTree as PlacesIcon,
  House,
} from "lucide-react";
import {
  askNewItem,
  blankFile,
  BottomSheet,
  Button,
  ConfirmDialog,
  keepWindowState,
  newFileRows,
  placeFrom,
  readWindowState,
  opensWithAnApp,
  TEMPLATES_DIR,
  Toggle,
  useConfirm,
  usePrompt,
  useSystem,
  useTopWindowKeydown,
  useLongPress,
  type ContextMenuItem,
  type NewFileRow,
  type TemplateEntry,
} from "@imbatranim/ui";
import { TrashDialog } from "./components/TrashDialog";
import { PropertiesDialog } from "./components/PropertiesDialog";
import { ScrollArea } from "@imbatranim/ui";
import { Tooltip } from "@imbatranim/ui";
import { cn } from "@imbatranim/ui";
import { useVirtualList, type SelectMode } from "@imbatranim/ui";
import { useElementSize, useTouchOnly } from "@imbatranim/ui";
import { Breadcrumb } from "./components/Breadcrumb";
import { SearchBox } from "./components/SearchBox";
import { SearchResults } from "./components/SearchResults";
import { FileList } from "./components/FileList";
import { FileGrid } from "./components/FileGrid";
import { FolderTree } from "./components/FolderTree";
import { UploadDropzone } from "./components/UploadDropzone";
import { PreviewPane } from "./components/PreviewPane";
import { ContextMenu } from "@imbatranim/ui";
import { FS_ROOTS } from "./types";
import type { FsEntry } from "./types";
import { useOrderedEntries } from "./hooks/useOrderedEntries";
import { resolveOpenApp } from "./lib/openWith";
import { isLauncherFile, launcherApp } from "./lib/launcherFile";
import { OpenWithDialog } from "./components/OpenWithDialog";
import { ExtractDialog, type ExtractPrompt } from "./components/ExtractDialog";
import { compressPaths, errorMessage } from "./api/archiveApi";
import { listDirectory, readContent } from "./api/filesApi";
import { runExtractJob } from "./lib/extractJob";
import {
  archiveKind,
  crumbTarget,
  entryNamesFor,
  folderEntries,
  loneOutputName,
  uniqueArchiveName,
} from "./lib/archiveView";
import { buildMenuItems } from "./lib/buildMenuItems";
import { nextSort, gridColumns, gridRowCount, TILE_HEIGHT } from "./lib/fileSort";
import { usePreviewPaneSettings } from "./store/previewPaneStore";
import { useFileViewSettings } from "./store/fileViewStore";
import { parentOf, resultCountLabel, scopeLabel } from "./lib/searchPresentation";
import { useFileSearch } from "./hooks/useFileSearch";
import { useFileVerbKeys } from "./hooks/useFileVerbKeys";
import { useFileSelection } from "./hooks/useFileSelection";
import { useFileClipboard } from "./hooks/useFileClipboard";
import { useDeleteFlow } from "./hooks/useDeleteFlow";
import { usePaneResize } from "./hooks/usePaneResize";
import { useListKeyboardNav } from "./hooks/useListKeyboardNav";
import { PHONE, useMedia } from "./hooks/useMedia";
import {
  useArchiveListingQuery,
  useDirectoryQuery,
  useCreateDirectoryMutation,
  useDeleteEntryMutation,
  useMoveEntryMutation,
  useUploadFileMutation,
  useUploadFilesMutation,
  useDeleteEntriesMutation,
  useCopyEntriesMutation,
  useMoveEntriesMutation,
} from "./queries/filesQueries";

type MenuState = {
  x: number;
  y: number;
  entry: FsEntry | null;
};

function dirOf(p: string): string {
  const i = p.lastIndexOf("/");
  return i === -1 ? "" : p.slice(0, i);
}

function baseOf(p: string): string {
  return p.slice(p.lastIndexOf("/") + 1);
}

function extractAllPrompt(archiveName: string): ExtractPrompt {
  const beside = loneOutputName(archiveName);
  return beside ? { archiveName, what: beside, beside } : { archiveName, what: "everything" };
}

const READ_ONLY_NOTE = "This is a read-only view of an archive. Extract it to change anything.";

function triggerDownload(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const NO_ENTRIES: FsEntry[] = [];

const NEW_FOLDER = newFileRows(() => false, [])[0];

/** A phone's two-line row is a finger tall, the 44 px touch target. */
const COMPACT_ROW_HEIGHT = 44;

const PHONE_TOOL = "size-target justify-center p-0";

export function FileManager({ windowId: _windowId }: { windowId: string }) {
  const system = useSystem();
  // Where the window was before a reload.
  const [kept] = useState(() => readWindowState(system.window));
  const [start] = useState(() => placeFrom(kept?.root, kept?.path));
  const [root, setRoot] = useState(start?.root ?? FS_ROOTS[0].id);
  const rootCfg = FS_ROOTS.find((r) => r.id === root) ?? FS_ROOTS[0];
  const [path, setPath] = useState(start?.path ?? "");

  const [archive, setArchive] = useState<{ path: string; name: string } | null>(null);
  const [inner, setInner] = useState("");
  const inArchive = archive !== null;
  const [extractFor, setExtractFor] = useState<{
    prompt: ExtractPrompt;
    archivePath: string;
    names?: string[];
  } | null>(null);
  const [job, setJob] = useState<{ label: string; percent: number } | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const queryClient = useQueryClient();

  const navConsumedRef = useRef(false);
  useEffect(() => {
    if (navConsumedRef.current) return;
    navConsumedRef.current = true;
    const intent = system.intents.consume<{
      navigatePath?: string;
      openPath?: string;
      root?: string;
    }>();
    const kind = intent?.openPath ? archiveKind(intent.openPath) : null;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (intent?.openPath && intent.root && kind) {
      const at = intent.openPath;
      setRoot(intent.root);
      setPath(dirOf(at));
      if (kind === "browse") setArchive({ path: at, name: baseOf(at) });
      else setExtractFor({ prompt: extractAllPrompt(baseOf(at)), archivePath: at });
    } else if (intent?.navigatePath !== undefined && intent.root) {
      setRoot(intent.root);
      setPath(intent.navigatePath);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [system]);

  const [query, setQuery] = useState("");
  const [contentMode, setContentMode] = useState(false);
  const [selectedHitPath, setSelectedHitPath] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [openWithFor, setOpenWithFor] = useState<FsEntry | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [actionError, setActionError] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [propsEntry, setPropsEntry] = useState<FsEntry | null>(null);

  const [menu, setMenu] = useState<MenuState | null>(null);
  const [templates, setTemplates] = useState<TemplateEntry[]>([]);

  const phone = useMedia(PHONE);
  const touchOnly = useTouchOnly();
  const [placesOpen, setPlacesOpen] = useState(false);
  const [moreAt, setMoreAt] = useState<{ x: number; y: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const openFilePicker = useCallback(() => fileInputRef.current?.click(), []);

  const failAction = useCallback(
    (message: string) => {
      setActionError(message);
      system.notify({ title: "File Manager", body: message, level: "error" });
    },
    [system],
  );

  const view = useFileViewSettings(kept?.view);
  useEffect(() => {
    const state = { root, path, view: view.viewMode };
    keepWindowState(system.window, state, { ...state, path: "" });
  }, [system, root, path, view.viewMode]);

  const previewPane = usePreviewPaneSettings();
  const {
    containerRef,
    resizing,
    previewPaneVisible,
    handlePaneResizeStart,
    handlePaneResizeKey,
    handlePaneResizeReset,
    paneMin,
    paneMax,
  } = usePaneResize(previewPane);

  const dirQuery = useDirectoryQuery(root, path);
  const archiveQuery = useArchiveListingQuery(root, archive?.path ?? null);
  const archiveListing = archiveQuery.data;
  const archiveEntries = useMemo(
    () => (archiveListing ? folderEntries(archiveListing, inner) : []),
    [archiveListing, inner],
  );
  const readShownFolder = useEffectEvent(() => {
    if (!inArchive) void dirQuery.refetch({ cancelRefetch: false });
  });
  useEffect(() => system.on("focus", () => readShownFolder()), [system]);
  const createDirMutation = useCreateDirectoryMutation(root, path);
  const { prompt: promptName, promptDialog } = usePrompt();
  const { confirm, confirmDialog } = useConfirm();
  const deleteMutation = useDeleteEntryMutation(root, path);
  const moveMutation = useMoveEntryMutation(root, path);
  const uploadMutation = useUploadFileMutation(root, path);
  const uploadManyMutation = useUploadFilesMutation(root, path);
  const deleteManyMutation = useDeleteEntriesMutation(root, path);
  const copyManyMutation = useCopyEntriesMutation(root, path);
  const moveManyMutation = useMoveEntriesMutation(root, path);

  const selection = useFileSelection();
  const { selected, setSelected } = selection;
  const clipboard = useFileClipboard({
    root,
    path,
    copyMutation: copyManyMutation,
    moveMutation: moveManyMutation,
    onError: failAction,
  });
  const deleteFlow = useDeleteFlow({
    selected,
    setSelected,
    deleteMutation,
    deleteManyMutation,
    onError: failAction,
    trashEnabled: root === "home",
    onTrashed: (label, count) =>
      system.notify({
        title: count === 1 ? "Moved to Trash" : `Moved ${count} items to Trash`,
        body: count === 1 ? label : undefined,
        level: "info",
      }),
  });

  function clearSearch() {
    setQuery("");
    setSelectedHitPath(null);
  }

  function switchRoot(nextRoot: string) {
    setRoot(nextRoot);
    setPath("");
    setArchive(null);
    setInner("");
    selection.clear();
    clearSearch();
  }

  function navigate(nextPath: string) {
    setPath(nextPath);
    setArchive(null);
    setInner("");
    selection.clear();
    clearSearch();
  }

  function showRootTop(nextRoot: string) {
    if (nextRoot === root) navigate("");
    else switchRoot(nextRoot);
  }

  function openArchive(entry: FsEntry) {
    setPath(dirOf(entry.path));
    setArchive({ path: entry.path, name: entry.name });
    setInner("");
    selection.clear();
    clearSearch();
  }

  function blockedInArchive(): boolean {
    if (!inArchive) return false;
    setActionError(READ_ONLY_NOTE);
    return true;
  }

  function guarded<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {
    return (...args) => {
      if (!blockedInArchive()) fn(...args);
    };
  }

  function askExtract(archivePath: string, archiveName: string, what: string, names?: string[]) {
    if (job) {
      failAction("An extraction is already running.");
      return;
    }
    setExtractFor({
      prompt: names ? { archiveName, what } : extractAllPrompt(archiveName),
      archivePath,
      names,
    });
  }

  function extractFromView(entry: FsEntry | null) {
    if (!archive || !archiveListing) return;
    const targets = entry ? verbTargets(entry) : [];
    if (targets.length === 0) {
      askExtract(archive.path, archive.name, "everything");
      return;
    }
    const names = entryNamesFor(
      archiveListing,
      targets.map((t) => t.path),
    );
    askExtract(archive.path, archive.name, targets.length === 1 ? targets[0].name : `${targets.length} items`, names);
  }

  async function runExtract(
    archivePath: string,
    prompt: ExtractPrompt,
    names: string[] | undefined,
    dest: string | undefined,
  ) {
    const label = `Extracting ${prompt.what} from ${prompt.archiveName}`;
    setJob({ label, percent: 0 });
    try {
      const result = await runExtractJob(system.http, { root, path: archivePath, dest, entries: names }, (percent) => {
        if (mountedRef.current) setJob({ label, percent });
      });
      system.notify({
        title: "Extraction complete",
        body: `${prompt.archiveName} → ${result.dest}`,
        level: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["fs-list"] });
    } catch (err) {
      const message = `Could not extract ${prompt.archiveName}: ${errorMessage(err)}`;
      system.notify({ title: "File Manager", body: message, level: "error" });
      if (mountedRef.current) setActionError(message);
    } finally {
      if (mountedRef.current) setJob(null);
    }
  }

  function handleCrumb(clicked: string) {
    if (!archive) {
      navigate(clicked);
      return;
    }
    const target = crumbTarget(archive.path, clicked);
    if (target.leave) {
      navigate(target.path);
      return;
    }
    setInner(target.inner);
    selection.clear();
  }

  function handleOpen(entry: FsEntry) {
    if (inArchive) {
      if (entry.type === "directory") {
        setInner(entry.path);
        selection.clear();
      } else extractFromView(entry);
      return;
    }
    if (entry.type === "directory") {
      navigate(entry.path);
      return;
    }
    const kind = archiveKind(entry.name);
    if (kind === "browse") {
      openArchive(entry);
      return;
    }
    if (kind === "extract") {
      askExtract(entry.path, entry.name, "everything");
      return;
    }
    if (isLauncherFile(entry.name)) {
      void openLauncher(entry);
      return;
    }
    openFile(entry);
  }

  function openFile(entry: FsEntry) {
    const appId = resolveOpenApp(system.intents.associations, root, entry.name);
    if (appId) {
      system.intents.openApp(appId, { openPath: entry.path, root });
      return;
    }
    setOpenWithFor(entry);
  }

  async function openLauncher(entry: FsEntry) {
    const appId = await readContent(system, root, entry.path)
      .then(({ content }) => launcherApp(content))
      .catch(() => null);
    if (appId !== null && system.intents.associations.openerName(appId) !== null) {
      const opened = system.intents.openApp(appId);
      if (opened !== "" || appId.startsWith("linux:")) return;
    }
    openFile(entry);
  }

  function openEntryWith(entry: FsEntry, appId: string) {
    system.intents.openApp(appId, { openPath: entry.path, root });
  }

  function handleRename(entry: FsEntry) {
    if (blockedInArchive()) return;
    setRenamingPath(entry.path);
    setRenameValue(entry.name);
  }

  function handleRenameCommit() {
    if (!renamingPath || !renameValue.trim()) {
      setRenamingPath(null);
      return;
    }
    const trimmed = renameValue.trim();
    const dir = renamingPath.includes("/") ? renamingPath.substring(0, renamingPath.lastIndexOf("/")) : "";
    if (/[\\/]/.test(trimmed) || trimmed === "." || trimmed === "..") {
      failAction("That name is not a valid filename.");
      setRenamingPath(null);
      return;
    }
    const newPath = dir ? `${dir}/${trimmed}` : trimmed;
    if (newPath === renamingPath) {
      setRenamingPath(null);
      return;
    }
    if ((dirQuery.data ?? []).some((e) => e.name === trimmed && e.path !== renamingPath)) {
      failAction(`"${trimmed}" already exists here.`);
      setRenamingPath(null);
      return;
    }
    moveMutation.mutate(
      { from: renamingPath, to: newPath },
      { onError: () => failAction(`Could not rename to "${trimmed}".`) },
    );
    setRenamingPath(null);
  }

  async function createNew(row: NewFileRow) {
    if (blockedInArchive()) return;
    const plan = await askNewItem(row, {
      prompt: promptName,
      names: async () => (await listDirectory(system.http, root, path)).map((e) => e.name),
      fail: failAction,
    });
    if (!plan) return;
    const filePath = path ? `${path}/${plan.name}` : plan.name;
    try {
      if (plan.kind === "folder") {
        await createDirMutation.mutateAsync(plan.name);
        return;
      }
      if (plan.kind === "copy") {
        const [copied] = await copyManyMutation.mutateAsync([{ from: plan.source, to: filePath }]);
        if (copied.status === "rejected") throw copied.reason;
      } else {
        await uploadMutation.mutateAsync({ path: filePath, file: await blankFile(plan.blank, plan.name) });
      }
    } catch {
      failAction(`Could not create "${plan.name}".`);
      return;
    }
    handleOpen({ name: plan.name, path: filePath, type: "file", size: 0, modifiedAt: "" });
  }

  async function handleUploadFiles(files: File[]) {
    if (blockedInArchive()) return;
    const existing = new Set((dirQuery.data ?? []).map((e) => e.name));
    const clashes = files.filter((f) => existing.has(f.name));
    let toUpload = files;
    if (clashes.length > 0) {
      const names = clashes.map((f) => f.name).join(", ");
      const toTrash = root === "home";
      const ok = await confirm({
        title: clashes.length === 1 ? "Replace file?" : "Replace files?",
        message:
          clashes.length === 1
            ? `"${names}" already exists here. ${toTrash ? "The old one goes to the Trash." : "Uploading replaces it."}`
            : toTrash
              ? `${clashes.length} files already exist here. The old ones go to the Trash: ${names}.`
              : `${clashes.length} files already exist here and will be replaced: ${names}.`,
        destructive: true,
        confirmLabel: "Replace",
      });
      if (!ok) {
        toUpload = files.filter((f) => !existing.has(f.name));
        if (toUpload.length === 0) return;
      }
    }
    const results = await uploadManyMutation.mutateAsync(
      toUpload.map((file) => ({ path: path ? `${path}/${file.name}` : file.name, file })),
    );
    const failed = toUpload.filter((_, i) => results[i].status === "rejected");
    if (failed.length > 0) {
      failAction(
        `Could not upload ${failed.length} file${failed.length !== 1 ? "s" : ""}: ${failed
          .map((f) => f.name)
          .join(", ")}.`,
      );
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (files && files.length > 0) {
      void handleUploadFiles(Array.from(files));
      e.target.value = "";
    }
  }

  function selectRow(entryPath: string, mode: SelectMode) {
    selection.select(
      entryPath,
      mode,
      orderedEntries.map((en) => en.path),
    );
  }

  function verbTargets(entry: FsEntry): FsEntry[] {
    return selected.has(entry.path) && selectedEntries.length > 1 ? selectedEntries : [entry];
  }

  const backgroundMenuOpen = menu !== null && menu.entry === null;
  useEffect(() => {
    if (!backgroundMenuOpen || root !== "home") return;
    let live = true;
    listDirectory(system.http, "home", TEMPLATES_DIR).then(
      (found) => {
        if (live) setTemplates(found);
      },
      () => {
        if (live) setTemplates([]);
      },
    );
    return () => {
      live = false;
    };
  }, [backgroundMenuOpen, root, system]);

  /* eslint-disable react-hooks/refs */
  const menuItems = menu
    ? buildMenuItems({
        entry: menu.entry,
        root,
        assoc: system.intents.associations,
        hasClipboard: clipboard.canPaste,
        onOpen: handleOpen,
        onOpenWith: (entry: FsEntry) => setOpenWithFor(entry),
        onDownload: (entry) => triggerDownload(system.fs.downloadUrl(root, entry.path), entry.name),
        onRename: handleRename,
        onCopy: (entry) => clipboard.copy(verbTargets(entry)),
        onCut: (entry) => clipboard.cut(verbTargets(entry)),
        verbCount: menu.entry && selected.has(menu.entry.path) ? Math.max(1, selected.size) : 1,
        onDelete: deleteFlow.requestSingle,
        newRows: newFileRows(
          opensWithAnApp((name) => system.intents.associations.resolveOpener(name)),
          root === "home" ? templates : [],
        ),
        onNew: (row) => void createNew(row),
        onProperties: (entry) => setPropsEntry(entry),
        onUpload: openFilePicker,
        onPaste: () => void clipboard.paste(),
        onRefresh: () => void (inArchive ? archiveQuery.refetch() : dirQuery.refetch()),
        inArchive,
        onExtractAll: () => extractFromView(null),
        onExtract: (entry) => (inArchive ? extractFromView(entry) : askExtract(entry.path, entry.name, "everything")),
        onEditInPaint: (entry) => {
          system.intents.openApp("paint", { openPath: entry.path, root });
        },
        onOpenInTerminal: (entry) => {
          system.intents.openApp("terminal", { root, path: entry?.path ?? path });
        },
        onCompare: (() => {
          if (!menu.entry || menu.entry.type !== "file") return null;
          if (selected.size !== 2 || !selected.has(menu.entry.path)) return null;
          const files = (dirQuery.data ?? []).filter((e) => selected.has(e.path) && e.type === "file");
          if (files.length !== 2) return null;
          return () =>
            system.intents.openApp("diff", {
              leftRoot: root,
              leftPath: files[0].path,
              rightRoot: root,
              rightPath: files[1].path,
            });
        })(),
        onCompress: (entry) => {
          const paths =
            selected.has(entry.path) && selected.size > 1
              ? orderedEntries.filter((e) => selected.has(e.path)).map((e) => e.path)
              : [entry.path];
          void handleCompress(paths, paths.length > 1 ? "archive" : entry.name);
        },
      })
    : [];
  /* eslint-enable react-hooks/refs */

  async function handleCompress(paths: string[], base: string) {
    const name = uniqueArchiveName(
      base,
      (dirQuery.data ?? []).map((e) => e.name),
    );
    const dest = path ? `${path}/${name}` : name;
    try {
      const res = await compressPaths(system.http, root, paths, dest, "zip");
      system.notify({
        title: "Archive created",
        body: `${res.entries} file${res.entries === 1 ? "" : "s"} → ${res.dest}`,
        level: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["fs-list"] });
    } catch (err) {
      failAction(`Could not create ${name}: ${errorMessage(err)}`);
    }
  }

  const entries = inArchive ? archiveEntries : (dirQuery.data ?? NO_ENTRIES);
  const isLoading = inArchive ? archiveQuery.isLoading : dirQuery.isLoading;
  const isError = inArchive ? archiveQuery.isError : dirQuery.isError;
  const isFetching = inArchive ? archiveQuery.isFetching : dirQuery.isFetching;

  const { visibleEntries, orderedEntries, selectedEntries } = useOrderedEntries(
    entries,
    view.showHidden,
    view.sort.key,
    view.sort.dir,
    selected,
  );
  const hiddenCount = entries.length - visibleEntries.length;

  // One handler for the whole listing: a right-click, or a long press on a touch screen, opens the menu of the row
  // under the pointer (selecting it first), or the folder's own menu from the space between rows.
  const listingPress = useLongPress<HTMLDivElement>(
    ({ clientX, clientY, target }) => {
      const row = target instanceof Element ? target.closest<HTMLElement>("[data-entry-path]") : null;
      const entry = row ? orderedEntries.find((en) => en.path === row.dataset.entryPath) : undefined;
      if (entry && !selected.has(entry.path)) selectRow(entry.path, "replace");
      setMenu({ x: clientX, y: clientY, entry: entry ?? null });
    },
    { ignore: (target) => target instanceof HTMLInputElement },
  );

  function refresh() {
    void (inArchive ? archiveQuery.refetch() : dirQuery.refetch());
  }

  /** Under 600 px the toolbar keeps Places, Home, New Folder, Upload and Paste; the rest of it is here. */
  function moreItems(): ContextMenuItem[] {
    const items: ContextMenuItem[] = [];
    if (clipboard.clipboard) items.push({ label: "Clear clipboard", icon: <X size={12} />, onSelect: clipboard.clear });
    if (selected.size > 1 && !inArchive) {
      items.push({
        label: `Delete ${selected.size}`,
        icon: <Trash2 size={12} />,
        danger: true,
        onSelect: () => deleteFlow.requestBatch(),
      });
    }
    if (root === "home") items.push({ label: "Trash", icon: <Trash2 size={12} />, onSelect: () => setTrashOpen(true) });
    items.push(
      { label: "Refresh", icon: <RefreshCw size={12} />, onSelect: refresh },
      { type: "separator" },
      { label: "Show hidden files", checked: view.showHidden, onSelect: view.toggleHidden },
      {
        label: "Icons view",
        checked: view.viewMode === "icons",
        onSelect: () => view.setViewMode(view.viewMode === "icons" ? "details" : "icons"),
      },
    );
    return items;
  }

  const clipboardLabel = clipboard.clipboard
    ? clipboard.clipboard.entries.length === 1
      ? clipboard.clipboard.entries[0].name
      : `${clipboard.clipboard.entries.length} items`
    : "";

  const searchActive = !inArchive && query.trim().length > 0;
  const search = useFileSearch(root, path, query, contentMode);

  function openHit(hit: { name: string; path: string; type: "file" | "directory" }) {
    handleOpen({ ...hit, size: 0, modifiedAt: "" });
  }

  const hitParentPath = selectedHitPath ? parentOf(selectedHitPath) : path;
  const hitDirQuery = useDirectoryQuery(root, searchActive ? hitParentPath : path);
  const selectedHitEntry =
    searchActive && selectedHitPath ? ((hitDirQuery.data ?? []).find((e) => e.path === selectedHitPath) ?? null) : null;
  const previewEntries = inArchive ? [] : searchActive ? (selectedHitEntry ? [selectedHitEntry] : []) : selectedEntries;

  function focusSearch() {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }

  useTopWindowKeydown(
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "f") return;
      if (renamingPath !== null) return;
      e.preventDefault();
      focusSearch();
    },
    { ignoreTextEntry: false },
  );

  const viewportRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);

  const [headerHeight, setHeaderHeight] = useState(0);
  const showList = !isLoading && !isError && orderedEntries.length > 0;
  useLayoutEffect(() => {
    if (!showList || view.viewMode !== "details") return;
    const thead = listContainerRef.current?.querySelector("thead");
    if (thead) setHeaderHeight(thead.getBoundingClientRect().height);
  }, [showList, view.viewMode, phone]);

  const [listPane, attachListPane] = useElementSize();
  const columns = view.viewMode === "icons" ? gridColumns(listPane.width) : 1;

  const isIcons = view.viewMode === "icons";
  const rowVirtualizer = useVirtualList<HTMLElement>({
    count: isIcons ? gridRowCount(orderedEntries.length, columns) : orderedEntries.length,
    getScrollElement: () => viewportRef.current,
    estimateSize: () => (isIcons ? TILE_HEIGHT : phone ? COMPACT_ROW_HEIGHT : 29),
    scrollMargin: isIcons ? 0 : headerHeight,
  });

  const attachListContainer = useCallback((el: HTMLDivElement | null) => {
    listContainerRef.current = el;
  }, []);

  // The column count follows the scroller's own width. The listing's width is max(scroller, grid), so measuring the
  // listing would keep a grid that once got wide at that many columns after the window narrows.
  const attachViewport = useCallback(
    (el: HTMLDivElement | null) => {
      viewportRef.current = el;
      const detach = attachListPane(el);
      return () => {
        viewportRef.current = null;
        detach?.();
      };
    },
    [attachListPane],
  );

  const { handleListKeyDown } = useListKeyboardNav({
    orderedEntries,
    selectedEntries,
    renamingPath,
    onOpen: handleOpen,
    setSelected,
    selectRange: selection.selectRange,
    setAnchor: selection.setAnchor,
    getCursor: selection.getCursor,
    scrollToIndex: (index) => rowVirtualizer.scrollToIndex(isIcons ? Math.floor(index / columns) : index),
    columns,
  });

  const modalOpen =
    trashOpen || openWithFor !== null || propsEntry !== null || extractFor !== null || deleteFlow.dialogOpen;

  const { handleVerbKeyDown } = useFileVerbKeys({
    orderedEntries,
    selectedEntries,
    renamingPath,
    modalOpen,
    menuOpen: menu !== null || moreAt !== null,
    onRename: handleRename,
    onDelete: guarded((permanent: boolean) => {
      if (selectedEntries.length === 1) deleteFlow.requestSingle(selectedEntries[0], permanent);
      else deleteFlow.requestBatch(permanent);
    }),
    onCopy: guarded(clipboard.copy),
    onCut: guarded(clipboard.cut),
    onPaste: guarded(() => void clipboard.paste()),
    onSelectAll: selection.selectAll,
    onOpenMenu: (entry, point) => setMenu({ x: point.x, y: point.y, entry }),
    scrollToIndex: (index) => rowVirtualizer.scrollToIndex(isIcons ? Math.floor(index / columns) : index),
    listRef: listContainerRef,
  });

  function handleListKeys(e: React.KeyboardEvent) {
    handleListKeyDown(e);
    if (!e.defaultPrevented) handleVerbKeyDown(e);
  }

  function handleAppKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "h") return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    e.preventDefault();
    view.toggleHidden();
  }

  return (
    <div
      ref={containerRef}
      onKeyDown={handleAppKeyDown}
      className="bg-surface-container-lowest relative flex h-full flex-col"
    >
      {phone ? (
        <div className="border-outline-variant bg-surface-container-low flex items-center gap-1 border-b px-2 py-1">
          <Button variant="default" size="sm" className="min-h-target gap-1" onClick={() => setPlacesOpen(true)}>
            <PlacesIcon size={14} aria-hidden />
            Places
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={PHONE_TOOL}
            aria-label="Home"
            title="Home"
            onClick={() => showRootTop("home")}
          >
            <House size={16} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={PHONE_TOOL}
            aria-label="New Folder"
            title={inArchive ? READ_ONLY_NOTE : "New Folder"}
            disabled={inArchive}
            onClick={() => void createNew(NEW_FOLDER)}
          >
            <FolderPlus size={16} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={PHONE_TOOL}
            aria-label="Upload"
            title={inArchive ? READ_ONLY_NOTE : "Upload"}
            disabled={inArchive}
            onClick={openFilePicker}
          >
            <Upload size={16} />
          </Button>
          {clipboard.clipboard && (
            <Button
              variant="ghost"
              size="sm"
              className={PHONE_TOOL}
              aria-label={`Paste (${clipboard.clipboard.mode === "cut" ? "move" : "copy"}: ${clipboardLabel})`}
              title={`Paste (${clipboard.clipboard.mode === "cut" ? "move" : "copy"}: ${clipboardLabel})`}
              disabled={!clipboard.canPaste}
              onClick={guarded(() => void clipboard.paste())}
            >
              <Clipboard size={16} />
            </Button>
          )}
          <div className="flex-1" />
          <Button
            variant="ghost"
            size="sm"
            className={PHONE_TOOL}
            aria-label="More"
            aria-haspopup="menu"
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              setMoreAt({ x: box.right, y: box.bottom });
            }}
          >
            <EllipsisVertical size={16} />
          </Button>
        </div>
      ) : (
        <div className="border-outline-variant bg-surface-container-low flex items-center gap-1 border-b px-2 py-1">
          <div className="mr-1 flex items-center gap-0.5">
            {FS_ROOTS.map((r) => (
              <Button
                key={r.id}
                variant={r.id === root ? "selected" : "default"}
                size="sm"
                onClick={() => switchRoot(r.id)}
              >
                {r.label}
              </Button>
            ))}
          </div>

          <div className="bg-outline-variant mx-1 h-4 w-px" />

          <Button
            variant="default"
            size="sm"
            className="flex items-center gap-1"
            disabled={inArchive}
            title={inArchive ? READ_ONLY_NOTE : undefined}
            onClick={() => void createNew(NEW_FOLDER)}
          >
            <FolderPlus size={12} />
            New Folder
          </Button>

          <Button
            variant="default"
            size="sm"
            className="flex items-center gap-1"
            disabled={inArchive}
            title={inArchive ? READ_ONLY_NOTE : undefined}
            onClick={openFilePicker}
          >
            <Upload size={12} />
            Upload
          </Button>

          {clipboard.clipboard && (
            <Button
              variant="default"
              size="sm"
              className="flex items-center gap-1"
              disabled={!clipboard.canPaste}
              onClick={guarded(() => void clipboard.paste())}
            >
              <Clipboard size={12} />
              Paste{" "}
              <span className="text-on-surface-variant">
                ({clipboard.clipboard.mode === "cut" ? "move" : "copy"}: {clipboardLabel})
              </span>
            </Button>
          )}

          {selected.size > 1 && !inArchive && (
            <Button
              variant="destructive"
              size="sm"
              className="flex items-center gap-1"
              onClick={(e) => deleteFlow.requestBatch(e.shiftKey)}
            >
              <Trash2 size={12} />
              Delete {selected.size}
            </Button>
          )}

          {clipboard.clipboard && (
            <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={clipboard.clear}>
              <X size={11} />
            </Button>
          )}

          {root === "home" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-5 gap-1 px-1.5"
              title="Open the Trash"
              onClick={() => setTrashOpen(true)}
            >
              <Trash2 size={11} />
              Trash
            </Button>
          )}

          <div className="flex-1" />

          <Button
            variant="ghost"
            size="sm"
            className="h-5 w-5 p-0"
            aria-label={isFetching ? "Refreshing" : "Refresh"}
            title={isFetching ? "Refreshing…" : "Refresh"}
            aria-busy={isFetching}
            onClick={() => void (inArchive ? archiveQuery.refetch() : dirQuery.refetch())}
          >
            <RefreshCw size={12} className={cn(isFetching && "text-primary motion-safe:animate-spin")} />
          </Button>

          <Tooltip
            content={
              view.showHidden
                ? `Hide hidden files (Ctrl+H)`
                : hiddenCount > 0
                  ? `Show ${hiddenCount} hidden item${hiddenCount === 1 ? "" : "s"} (Ctrl+H)`
                  : "Show hidden files (Ctrl+H)"
            }
          >
            <Toggle
              pressed={view.showHidden}
              onPressedChange={view.toggleHidden}
              aria-label="Show hidden files"
              render={<Button variant={view.showHidden ? "selected" : "ghost"} size="sm" className="h-5 w-5 p-0" />}
            >
              {view.showHidden ? <Eye size={12} /> : <EyeOff size={12} />}
            </Toggle>
          </Tooltip>

          <Tooltip content={view.viewMode === "icons" ? "Details view" : "Icons view"}>
            <Button
              variant="ghost"
              size="sm"
              className="h-5 w-5 p-0"
              aria-label={view.viewMode === "icons" ? "Switch to details view" : "Switch to icons view"}
              onClick={() => view.setViewMode(view.viewMode === "icons" ? "details" : "icons")}
            >
              {view.viewMode === "icons" ? <List size={12} /> : <LayoutGrid size={12} />}
            </Button>
          </Tooltip>

          <Tooltip content={previewPane.open ? "Hide preview pane" : "Show preview pane"}>
            <Toggle
              pressed={previewPane.open}
              onPressedChange={previewPane.toggle}
              aria-label="Show preview pane"
              render={<Button variant={previewPane.open ? "selected" : "ghost"} size="sm" className="h-5 w-5 p-0" />}
            >
              {previewPane.open ? <PanelRightClose size={12} /> : <PanelRight size={12} />}
            </Toggle>
          </Tooltip>
        </div>
      )}
      <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileInputChange} />

      <Breadcrumb
        root={root}
        rootLabel={rootCfg.label}
        path={archive ? (inner ? `${archive.path}/${inner}` : archive.path) : path}
        onNavigate={handleCrumb}
        right={
          inArchive ? undefined : (
            <SearchBox
              value={query}
              onChange={setQuery}
              rootLabel={rootCfg.label}
              path={path}
              contentMode={contentMode}
              onToggleContentMode={() => setContentMode((v) => !v)}
              onRun={search.run}
              onClear={clearSearch}
              onStepIntoResults={() => {
                if (search.hits.length === 0) return;
                setSelectedHitPath(search.hits[0].path);
                resultsRef.current?.focus();
              }}
              searching={search.searching}
              inputRef={searchInputRef}
            />
          )
        }
      />

      {archive && archiveListing && (
        <div className="border-outline-variant bg-surface-container-low flex flex-wrap items-center gap-2 border-b px-2 py-1">
          <Lock size={11} className="text-on-surface-variant shrink-0" aria-hidden />
          <span className="font-ui text-on-surface-variant text-label min-w-0 flex-1">
            Read-only: inside {archive.name}. Extract to open or change files.
            {archiveListing.encrypted && " It is encrypted, so it cannot be extracted."}
            {archiveListing.truncated && " The list is cut short because the archive is very large."}
            {archiveListing.refused.length > 0 &&
              ` ${archiveListing.refused.length} unsafe entr${archiveListing.refused.length === 1 ? "y" : "ies"} (${archiveListing.refused[0].name}) will make extraction fail.`}
          </span>
          <Button
            variant="default"
            size="sm"
            className="flex items-center gap-1"
            disabled={selected.size === 0 || archiveListing.encrypted || job !== null}
            onClick={() => {
              const first = selectedEntries[0];
              if (first) extractFromView(first);
            }}
          >
            <PackageOpen size={12} />
            Extract selected ({selected.size})
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="flex items-center gap-1"
            disabled={archiveListing.encrypted || job !== null}
            onClick={() => extractFromView(null)}
          >
            <PackageOpen size={12} />
            Extract all
          </Button>
        </div>
      )}

      {job && (
        <div className="border-outline-variant bg-surface-container-low flex items-center gap-2 border-b px-2 py-1">
          <span className="font-ui text-label min-w-0 flex-1 truncate">{job.label}</span>
          <div
            className="rounded-control border-outline-variant h-2 w-32 shrink-0 overflow-hidden border"
            role="progressbar"
            aria-label={job.label}
            aria-valuenow={job.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="bg-primary h-full w-full origin-left transition-transform motion-reduce:transition-none"
              style={{ transform: `scaleX(${Math.min(100, Math.max(0, job.percent)) / 100})` }}
            />
          </div>
          <span className="font-ui text-on-surface-variant text-label w-8 text-right tabular-nums">{job.percent}%</span>
        </div>
      )}

      {actionError && (
        <div className="border-outline-variant bg-surface-container-low flex items-center gap-2 border-b px-2 py-1">
          <span className="font-ui text-error text-control flex-1">{actionError}</span>
          <Button variant="ghost" size="sm" className="h-5 w-5 p-0" onClick={() => setActionError(null)}>
            <X size={11} />
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {!phone && (
          <div className="border-outline-variant bg-surface-container-low w-52 shrink-0 border-r">
            <ScrollArea className="h-full w-full">
              <FolderTree root={root} rootLabel={rootCfg.label} currentPath={path} onNavigate={navigate} />
            </ScrollArea>
          </div>
        )}

        {searchActive ? (
          <SearchResults
            hits={search.hits}
            truncated={search.truncated}
            searching={search.searching}
            stale={search.stale}
            awaitingRun={search.awaitingRun}
            error={search.error}
            query={query}
            contentMode={contentMode}
            rootLabel={rootCfg.label}
            path={path}
            selectedPath={selectedHitPath}
            onSelect={setSelectedHitPath}
            onOpen={openHit}
            tapOpens={touchOnly}
            onDismiss={() => {
              clearSearch();
              focusSearch();
            }}
            containerRef={resultsRef}
          />
        ) : (
          <UploadDropzone onFiles={(files) => void handleUploadFiles(files)} className="min-w-0 flex-1 overflow-hidden">
            <ScrollArea
              className="[container-type:size] h-full w-full"
              orientation={phone ? "vertical" : "both"}
              viewportRef={attachViewport}
            >
              {isLoading && (
                <div className="text-on-surface-variant font-ui text-control flex items-center justify-center py-12">
                  Loading…
                </div>
              )}
              {isError && (
                <div className="text-error font-ui text-control flex items-center justify-center py-12">
                  {inArchive ? `Could not read ${archive.name}.` : "Could not load this folder."}
                </div>
              )}
              {!isLoading && !isError && (
                <div
                  ref={attachListContainer}
                  onClick={selection.clear}
                  {...listingPress}
                  onKeyDown={handleListKeys}
                  tabIndex={0}
                  data-fm-listing=""
                  className="focus-visible:ring-primary min-h-[100cqh] outline-none focus-visible:ring-2 focus-visible:ring-inset"
                >
                  {orderedEntries.length === 0 && hiddenCount > 0 ? (
                    <div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12">
                      <EyeOff size={32} strokeWidth={1} />
                      <span className="font-ui text-control">
                        {hiddenCount} hidden item{hiddenCount === 1 ? "" : "s"}, nothing else here
                      </span>
                      <Button variant="default" size="sm" onClick={view.toggleHidden}>
                        Show hidden files
                      </Button>
                    </div>
                  ) : isIcons ? (
                    <FileGrid
                      entries={orderedEntries}
                      virtualizer={rowVirtualizer}
                      columns={columns}
                      selected={selected}
                      onSelect={selectRow}
                      onOpen={handleOpen}
                      tapOpens={touchOnly}
                      renamingPath={renamingPath}
                      renameValue={renameValue}
                      onRenameChange={setRenameValue}
                      onRenameCommit={handleRenameCommit}
                      onRenameCancel={() => setRenamingPath(null)}
                    />
                  ) : (
                    <FileList
                      entries={orderedEntries}
                      sort={view.sort}
                      onSortChange={(key) => view.setSort(nextSort(view.sort, key))}
                      virtualizer={rowVirtualizer}
                      root={root}
                      selected={selected}
                      onSelect={selectRow}
                      onOpen={handleOpen}
                      onRename={handleRename}
                      onCopy={guarded((entry: FsEntry) => clipboard.copy(verbTargets(entry)))}
                      onCut={guarded((entry: FsEntry) => clipboard.cut(verbTargets(entry)))}
                      onDelete={guarded(deleteFlow.requestSingle)}
                      compact={phone}
                      tapOpens={touchOnly}
                      renamingPath={renamingPath}
                      renameValue={renameValue}
                      onRenameChange={setRenameValue}
                      onRenameCommit={handleRenameCommit}
                      onRenameCancel={() => setRenamingPath(null)}
                    />
                  )}
                </div>
              )}
            </ScrollArea>
          </UploadDropzone>
        )}

        {previewPaneVisible && (
          <>
            <div
              onMouseDown={handlePaneResizeStart}
              onDoubleClick={handlePaneResizeReset}
              onKeyDown={handlePaneResizeKey}
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Resize the preview pane"
              aria-valuemin={paneMin}
              aria-valuemax={paneMax}
              aria-valuenow={previewPane.width}
              className={cn(
                "bg-outline-variant hover:bg-primary w-1 shrink-0 cursor-col-resize transition-colors",
                "focus-visible:bg-primary focus-visible:w-1.5 focus-visible:outline-none",
                resizing && "bg-primary",
              )}
            />
            <div
              style={{ width: previewPane.width }}
              className="border-outline-variant bg-surface-container-low shrink-0 border-l"
            >
              <PreviewPane root={root} selectedEntries={previewEntries} className="h-full" />
            </div>
          </>
        )}
      </div>

      <div className="border-outline-variant bg-surface-container-low flex items-center border-t px-2 py-0.5">
        <span className="font-ui text-on-surface-variant text-label">
          {searchActive ? (
            <SearchStatus
              rootLabel={rootCfg.label}
              path={path}
              query={query.trim()}
              count={search.hits.length}
              searching={search.searching}
              truncated={search.truncated}
            />
          ) : (
            `${entries.length} item${entries.length !== 1 ? "s" : ""}`
          )}
          {!searchActive && selected.size > 0 && ` · ${selected.size} selected`}
          {clipboard.clipboard && ` · Clipboard: ${clipboardLabel} (${clipboard.clipboard.mode})`}
        </span>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}
      {moreAt && (
        <ContextMenu x={moreAt.x} y={moreAt.y} items={moreItems()} label="More" onClose={() => setMoreAt(null)} />
      )}

      {phone && (
        <BottomSheet open={placesOpen} onOpenChange={setPlacesOpen} title="Places" container={containerRef}>
          <div className="flex gap-1 pb-2">
            {FS_ROOTS.map((r) => (
              <Button
                key={r.id}
                variant={r.id === root ? "selected" : "default"}
                size="sm"
                className="min-h-target flex-1 justify-center"
                onClick={() => {
                  showRootTop(r.id);
                  setPlacesOpen(false);
                }}
              >
                {r.label}
              </Button>
            ))}
          </div>
          <FolderTree
            roomy
            root={root}
            rootLabel={rootCfg.label}
            currentPath={path}
            onNavigate={(next) => {
              navigate(next);
              setPlacesOpen(false);
            }}
          />
        </BottomSheet>
      )}

      {openWithFor && (
        <OpenWithDialog
          fileName={openWithFor.name}
          onPick={(appId) => openEntryWith(openWithFor, appId)}
          onClose={() => setOpenWithFor(null)}
        />
      )}
      {extractFor && (
        <ExtractDialog
          request={extractFor.prompt}
          root={root}
          archivePath={extractFor.archivePath}
          onExtract={(dest) => void runExtract(extractFor.archivePath, extractFor.prompt, extractFor.names, dest)}
          onClose={() => setExtractFor(null)}
        />
      )}
      {promptDialog}
      {confirmDialog}

      <PropertiesDialog
        entry={propsEntry}
        root={root}
        open={propsEntry !== null}
        onOpenChange={(o) => !o && setPropsEntry(null)}
      />

      <TrashDialog
        open={trashOpen}
        onOpenChange={setTrashOpen}
        root={root}
        currentPath={path}
        onRestored={(p) =>
          system.notify({
            title: "Restored from Trash",
            body: p,
            level: "success",
          })
        }
        onError={failAction}
      />

      <ConfirmDialog
        open={deleteFlow.dialogOpen}
        title={deleteFlow.willTrash ? "Move to Trash" : "Delete permanently"}
        message={
          <>
            {deleteFlow.willTrash ? "Move " : "Permanently delete "}
            <span className="font-semibold">{deleteFlow.deleteLabel}</span>
            {deleteFlow.willTrash ? " to the Trash? You can restore it from there." : "? This cannot be undone."}
          </>
        }
        confirmLabel={deleteFlow.willTrash ? "Move to Trash" : "Delete permanently"}
        destructive
        onConfirm={() => void deleteFlow.confirm()}
        onCancel={deleteFlow.cancel}
      />
    </div>
  );
}

function SearchStatus({
  rootLabel,
  path,
  query,
  count,
  searching,
  truncated,
}: {
  rootLabel: string;
  path: string;
  query: string;
  count: number;
  searching: boolean;
  truncated: boolean;
}) {
  const head = searching && count === 0 ? "Searching" : resultCountLabel(count);
  return <>{`${head} for “${query}” in ${scopeLabel(rootLabel, path)}${truncated ? " · stopped early" : ""}`}</>;
}
