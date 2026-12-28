import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Terminal as XTerm, type IBufferRange, type IMarker } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";
import { ChevronDown, ChevronUp, Plug, RotateCw, Search, X } from "lucide-react";
import { Button, cn, useConfirm, useSystem, useSystemAppearance } from "@imbatranim/ui";
import { usePtyConnection, type ShellTokenKeep } from "./hooks/usePtyConnection";
import { useStickyModifiers } from "./hooks/useStickyModifiers";
import { ExtraKeys } from "./ExtraKeys";
import { keySequence, type ExtraKey } from "./lib/extraKeys";
import { startFolderFrom } from "./ptyUrl";
import { safePaste } from "./lib/paste";
import { blinkWhileActive } from "./lib/cursorBlink";
import { linkAction } from "./lib/links";
import { applyMark, cwdFromOsc7, INITIAL_SHELL_STATE, windowTitle, type ShellState } from "./lib/shellState";
import { inFolder, keptShell } from "./lib/keptShell";
import { finishedToast, loadNotifyLong } from "./lib/commandNotify";
import { loadScreenReader, onScreenReaderChange } from "./lib/screenReader";
import { arrowKeys, arrowsTo, type Cell } from "./lib/promptCursor";
import { progressReporter } from "./lib/progress";
import { TypeAheadOverlay } from "./lib/TypeAheadOverlay";
import { colorSchemeReports, type ColorMode, type ColorSchemeReports } from "./lib/colorSchemeReports";
import { buildXtermTheme, documentVarResolver } from "./lib/xtermTheme";
import {
  DEFAULT_FONT_SIZE,
  loadFontSize,
  saveFontSize,
  stepFontSize,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
} from "./lib/fontSize";

function textInRange(term: XTerm, range: IBufferRange): string {
  const buffer = term.buffer.active;
  let text = "";
  for (let y = range.start.y; y <= range.end.y; y++) {
    const line = buffer.getLine(y - 1);
    if (!line) continue;
    const from = y === range.start.y ? range.start.x - 1 : 0;
    const to = y === range.end.y ? range.end.x : undefined;
    text += line.translateToString(true, from, to);
  }
  return text;
}

const SCROLLBACK = 5000;

const FONT_FAMILY = 'ui-monospace, SFMono-Regular, Menlo, Monaco, "Cascadia Code", "Roboto Mono", monospace';

export function Terminal(_props: { windowId: string }) {
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [generation, setGeneration] = useState(0);
  const getTerm = useCallback(() => termRef.current, []);

  const [fontSize, setFontSize] = useState(loadFontSize);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const system = useSystem();

  const openLinkRef = useRef<(uri: string, shownText?: string) => void>(() => undefined);
  const [linkTip, setLinkTip] = useState<{ url: string; left: number; top: number } | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<ShellState>(INITIAL_SHELL_STATE);
  const promptMarksRef = useRef<IMarker[]>([]);
  const inputStartRef = useRef<{ marker: IMarker; col: number } | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const colorReportsRef = useRef<ColorSchemeReports | null>(null);
  const colorModeRef = useRef<ColorMode>("dark");
  const titleRef = useRef("Terminal");
  const typeAheadRef = useRef<TypeAheadOverlay | null>(null);

  const { theme, accent } = useSystemAppearance();
  const screenReader = useSyncExternalStore(onScreenReaderChange, loadScreenReader);
  const { armed, toggle: toggleModifier, release: releaseModifiers, apply: applyModifiers } = useStickyModifiers();

  const refit = useCallback((send?: (cols: number, rows: number) => void, t?: XTerm | null) => {
    try {
      fitRef.current?.fit();
    } catch {
      /* container may be mid-layout or zero-sized */
    }
    const inst = t ?? null;
    if (inst && send) send(inst.cols, inst.rows);
  }, []);

  const keep = useMemo<ShellTokenKeep>(
    () => ({
      saved: () => keptShell(system.window.savedState?.() ?? null)?.token ?? null,
      folder: () => keptShell(system.window.savedState?.() ?? null)?.folder ?? null,
      save: (token) => system.window.saveState?.(token),
    }),
    [system],
  );
  const [start] = useState(() => startFolderFrom(system.intents.consume()));
  const onOutput = useCallback((data: string | Uint8Array) => typeAheadRef.current?.output(data), []);
  const { status, sendInput, sendResize, sendClose, reconnect } = usePtyConnection({
    getTerm,
    generation,
    keep,
    start,
    onOutput,
  });
  const sendKeys = useCallback(
    (data: string) => {
      typeAheadRef.current?.key(data);
      sendInput(data);
    },
    [sendInput],
  );

  const attachHost = useCallback((host: HTMLDivElement | null) => {
    hostRef.current = host;
    if (!host) return;

    const instance = new XTerm({
      scrollback: SCROLLBACK,
      allowProposedApi: true,
      cursorBlink: true,
      fontSize: loadFontSize(),
      fontFamily: FONT_FAMILY,
      theme: buildXtermTheme(
        document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark",
        documentVarResolver(),
      ),
      linkHandler: {
        allowNonHttpProtocols: true,
        activate: (_event, uri, range) => openLinkRef.current(uri, textInRange(instance, range)),
        hover: (event, uri) => {
          const pane = paneRef.current?.getBoundingClientRect();
          if (!pane) return;
          setLinkTip({ url: uri, left: event.clientX - pane.left + 12, top: event.clientY - pane.top + 16 });
        },
        leave: () => setLinkTip(null),
      },
    });
    const fit = new FitAddon();
    instance.loadAddon(fit);
    fitRef.current = fit;
    const search = new SearchAddon();
    instance.loadAddon(search);
    searchRef.current = search;
    instance.loadAddon(new Unicode11Addon());
    instance.unicode.activeVersion = "11";
    instance.loadAddon(new WebLinksAddon((_, uri) => openLinkRef.current(uri)));
    instance.open(host);

    try {
      fit.fit();
    } catch {
      /* container may not be laid out yet on first paint */
    }

    termRef.current = instance;
    setGeneration((g) => g + 1);

    return () => {
      fitRef.current = null;
      searchRef.current = null;
      termRef.current = null;
      instance.dispose();
    };
  }, []);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const show = () => {
      const pane = paneRef.current;
      if (!pane) return;
      const state = shellRef.current;
      pane.dataset.shellPhase = state.phase;
      pane.dataset.shellExit = state.lastExit === null ? "" : String(state.lastExit);
      pane.dataset.shellCwd = state.cwd ?? "";
    };
    const progress = progressReporter((p) => system.window.setProgress?.(p));
    const progressOsc = instance.parser.registerOscHandler(9, (payload) => progress.report(payload));
    const marks = instance.parser.registerOscHandler(133, (payload) => {
      if (payload === "A") progress.clear();
      const before = shellRef.current;
      const now = Date.now();
      shellRef.current = applyMark(before, payload, now);
      if (before.phase === "running" && shellRef.current.phase === "prompt" && before.startedAt !== null) {
        const toast = finishedToast({
          startedAt: before.startedAt,
          endedAt: now,
          exit: shellRef.current.lastExit,
          title: titleRef.current,
          focused: system.window.isFocused(),
          enabled: loadNotifyLong(),
          windowId: system.windowId,
        });
        if (toast) system.notify(toast);
      }
      if (payload === "B") {
        inputStartRef.current?.marker.dispose();
        const marker = instance.registerMarker(0);
        inputStartRef.current = marker ? { marker, col: instance.buffer.active.cursorX } : null;
      }
      if (payload === "A") {
        const marker = instance.registerMarker(0);
        promptMarksRef.current = promptMarksRef.current.filter((m) => !m.isDisposed);
        if (marker) promptMarksRef.current.push(marker);
      }
      show();
      return true;
    });
    const cwd = instance.parser.registerOscHandler(7, (payload) => {
      const path = cwdFromOsc7(payload);
      if (path !== null) {
        shellRef.current = { ...shellRef.current, cwd: path };
        const kept = system.window.savedState?.() ?? null;
        const next = kept && inFolder(kept, path);
        if (next && next !== kept) system.window.saveState?.(next);
      }
      show();
      return true;
    });
    const bell = instance.onBell(() => {
      if (!system.window.isFocused()) system.window.requestAttention?.();
    });
    return () => {
      marks.dispose();
      cwd.dispose();
      progressOsc.dispose();
      progress.dispose();
      bell.dispose();
    };
  }, [generation, system]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const sub = instance.onTitleChange((title) => {
      titleRef.current = windowTitle(title);
      system.window.setTitle(titleRef.current);
    });
    return () => sub.dispose();
  }, [generation, system]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const sub = instance.onData((data) => sendKeys(applyModifiers(data)));
    return () => sub.dispose();
  }, [generation, sendKeys, applyModifiers]);

  useEffect(() => {
    const instance = termRef.current;
    const host = hostRef.current;
    if (!instance || !host) return;
    const typeAhead = new TypeAheadOverlay(instance, host);
    typeAheadRef.current = typeAhead;
    return () => {
      typeAheadRef.current = null;
      typeAhead.dispose();
    };
  }, [generation]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const blink = blinkWhileActive(instance);
    return () => blink.dispose();
  }, [generation]);

  useEffect(() => {
    const host = hostRef.current;
    const instance = termRef.current;
    if (!host || !instance) return;
    const ro = new ResizeObserver(() => refit(sendResize, instance));
    ro.observe(host);
    return () => ro.disconnect();
  }, [generation, sendResize, refit]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const mode: ColorMode = theme === "light" ? "light" : "dark";
    instance.options.theme = buildXtermTheme(mode, documentVarResolver());
    if (colorModeRef.current !== mode) {
      colorModeRef.current = mode;
      colorReportsRef.current?.modeChanged();
    }
  }, [generation, theme, accent]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    instance.options.screenReaderMode = screenReader;
  }, [generation, screenReader]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    const reports = colorSchemeReports(instance, () => colorModeRef.current, sendInput);
    colorReportsRef.current = reports;
    return () => {
      colorReportsRef.current = null;
      reports.dispose();
    };
  }, [generation, sendInput]);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    instance.options.fontSize = fontSize;
    saveFontSize(fontSize);
    refit(sendResize, instance);
  }, [generation, fontSize, sendResize, refit]);

  const zoom = useCallback((direction: 1 | -1 | 0) => {
    setFontSize((prev) => stepFontSize(prev, direction));
  }, []);

  const { confirm, confirmDialog } = useConfirm();

  useEffect(
    () =>
      system.window.onCloseRequest(async () => {
        if (shellRef.current.phase === "running") {
          const ok = await confirm({
            title: "Close the Terminal anyway?",
            message: "A command is still running.",
            confirmLabel: "Close",
            cancelLabel: "Cancel",
            destructive: true,
          });
          if (!ok) return false;
        }
        sendClose();
        return true;
      }),
    [system, sendClose, confirm],
  );

  const pasteText = useCallback(
    async (text: string) => {
      const instance = termRef.current;
      if (!instance) return;
      releaseModifiers();
      await safePaste(instance, text, (preview) =>
        confirm({
          title: "Paste into the terminal?",
          message: (
            <>
              <span>This text has a line break or a control sequence, so it may run a command as it arrives.</span>
              <pre className="rounded-control bg-surface-container-lowest text-on-surface text-label mt-2 max-h-40 overflow-auto p-2 font-mono whitespace-pre-wrap">
                {preview}
              </pre>
            </>
          ),
          confirmLabel: "Paste",
          cancelLabel: "Cancel",
        }),
      );
      instance.focus();
    },
    [confirm, releaseModifiers],
  );

  const paste = useCallback(async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      releaseModifiers();
      system.notify({
        title: "Paste blocked",
        body: "The browser would not grant clipboard access. Use the keyboard shortcut for your platform, or allow clipboard permission for this site.",
        level: "warning",
      });
      return;
    }
    await pasteText(text);
  }, [pasteText, releaseModifiers, system]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      void pasteText(e.clipboardData?.getData("text/plain") ?? "");
    };
    const isTextDrag = (e: DragEvent) =>
      !!e.dataTransfer && e.dataTransfer.types.includes("text/plain") && !e.dataTransfer.types.includes("Files");
    const onDragOver = (e: DragEvent) => {
      if (isTextDrag(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!isTextDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      void pasteText(e.dataTransfer?.getData("text/plain") ?? "");
    };
    host.addEventListener("paste", onPaste, { capture: true });
    host.addEventListener("dragover", onDragOver);
    host.addEventListener("drop", onDrop, { capture: true });
    return () => {
      host.removeEventListener("paste", onPaste, { capture: true });
      host.removeEventListener("dragover", onDragOver);
      host.removeEventListener("drop", onDrop, { capture: true });
    };
  }, [generation, pasteText]);

  const openLink = useCallback(
    async (uri: string, shownText?: string) => {
      const canHover = window.matchMedia?.("(hover: hover)").matches ?? true;
      const action = linkAction(uri, shownText === undefined ? { canHover } : { shownText, canHover });
      if (action.kind === "refuse") {
        system.notify({ title: "The Terminal opens only web links", level: "warning" });
        return;
      }
      if (action.kind === "ask") {
        const ok = await confirm({
          title: `Open a link to ${action.host}?`,
          message: (
            <>
              The link&apos;s text is not its address. It goes to{" "}
              <span className="font-mono break-all">{action.href}</span>.
            </>
          ),
          confirmLabel: "Open",
          cancelLabel: "Cancel",
        });
        if (!ok) return;
      }
      window.open(action.href, "_blank", "noopener,noreferrer");
    },
    [confirm, system],
  );
  useEffect(() => {
    openLinkRef.current = (uri, shownText) => void openLink(uri, shownText);
  }, [openLink]);

  const copy = useCallback(async () => {
    const selection = termRef.current?.getSelection();
    if (!selection) return;
    try {
      await navigator.clipboard.writeText(selection);
    } catch {
      system.notify({
        title: "Copy blocked",
        body: "The browser would not grant clipboard access.",
        level: "warning",
      });
    }
  }, [system]);

  const pressKey = useCallback((key: ExtraKey) => {
    const instance = termRef.current;
    if (instance) instance.input(keySequence(key, instance.modes.applicationCursorKeysMode));
  }, []);

  const openHere = useCallback(() => {
    const cwd = shellRef.current.cwd;
    const folder = cwd ? { cwd } : start;
    system.intents.openApp("terminal", folder ?? undefined);
  }, [system, start]);

  const jumpToPrompt = useCallback((direction: -1 | 1) => {
    const instance = termRef.current;
    if (!instance) return;
    const top = instance.buffer.active.viewportY;
    const lines = promptMarksRef.current.filter((m) => !m.isDisposed).map((m) => m.line);
    const target = direction < 0 ? lines.filter((l) => l < top).at(-1) : lines.find((l) => l > top);
    if (target !== undefined) instance.scrollToLine(target);
    else if (direction > 0) instance.scrollToBottom();
  }, []);

  useEffect(() => {
    const instance = termRef.current;
    if (!instance) return;
    instance.attachCustomKeyEventHandler((e) => {
      if (e.type !== "keydown") return true;
      if (e.shiftKey && e.key.toLowerCase() === "n" && ((e.ctrlKey && !e.altKey) || (e.altKey && !e.ctrlKey))) {
        e.preventDefault();
        openHere();
        return false;
      }
      if (e.ctrlKey && e.shiftKey && !e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        jumpToPrompt(e.key === "ArrowUp" ? -1 : 1);
        return false;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === "c") {
          void copy();
          return false;
        }
        if (key === "f") {
          setSearchOpen(true);
          requestAnimationFrame(() => searchInputRef.current?.focus());
          return false;
        }
      }
      if (mod && !e.shiftKey) {
        if (e.key === "+" || e.key === "=") {
          zoom(1);
          return false;
        }
        if (e.key === "-" || e.key === "_") {
          zoom(-1);
          return false;
        }
        if (e.key === "0") {
          zoom(0);
          return false;
        }
      }
      if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
        searchRef.current?.clearDecorations();
        instance.focus();
        return false;
      }
      return true;
    });
  }, [generation, paste, copy, zoom, searchOpen, jumpToPrompt, openHere]);

  useEffect(
    () =>
      system.shortcuts.document([
        {
          id: "terminal.prompt-previous",
          keys: "ctrl+shift+up",
          description: "Terminal: jump to the previous prompt",
          scope: "Editing",
        },
        {
          id: "terminal.prompt-next",
          keys: "ctrl+shift+down",
          description: "Terminal: jump to the next prompt",
          scope: "Editing",
        },
        {
          id: "terminal.new-here",
          keys: "ctrl+shift+n",
          description: "Terminal: a new Terminal in this one's folder",
          scope: "Editing",
          note: "In a browser tab Chrome and Edge keep it for a private window; Alt+Shift+N works there",
        },
        {
          id: "terminal.new-here-alt",
          keys: "alt+shift+n",
          description: "Terminal: a new Terminal in this one's folder",
          scope: "Editing",
        },
      ]),
    [system],
  );

  const findNext = useCallback((value: string) => {
    if (!value) return;
    searchRef.current?.findNext(value, { decorations: undefined });
  }, []);
  const findPrevious = useCallback((value: string) => {
    if (!value) return;
    searchRef.current?.findPrevious(value, { decorations: undefined });
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    pointerDownRef.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  }, []);
  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      const instance = termRef.current;
      const start = inputStartRef.current;
      const screen = hostRef.current?.querySelector(".xterm-screen");
      if (!down || !instance || !start || start.marker.isDisposed || !screen) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || instance.hasSelection()) return;
      if (shellRef.current.phase !== "input" || instance.modes.mouseTrackingMode !== "none") return;
      const buf = instance.buffer.active;
      if (buf.type !== "normal") return;

      const box = screen.getBoundingClientRect();
      const col = Math.floor(((e.clientX - box.left) / box.width) * instance.cols);
      const row = Math.floor(((e.clientY - box.top) / box.height) * instance.rows);
      if (col < 0 || row < 0 || col >= instance.cols || row >= instance.rows) return;

      const first = start.marker.line;
      const rows: Cell[][] = [];
      for (let y = first; ; y++) {
        const line = buf.getLine(y);
        if (!line || (y > first && !line.isWrapped)) break;
        const cells: Cell[] = [];
        for (let x = 0; x < instance.cols; x++) {
          const cell = line.getCell(x);
          cells.push({ chars: cell?.getChars() ?? "", width: cell?.getWidth() ?? 1 });
        }
        rows.push(cells);
      }
      const n = arrowsTo(
        { rows, startCol: start.col, cursor: { row: buf.baseY + buf.cursorY - first, col: buf.cursorX } },
        { row: buf.viewportY + row - first, col },
      );
      if (n) sendKeys(arrowKeys(n, instance.modes.applicationCursorKeysMode));
    },
    [sendKeys],
  );

  const onAuxClick = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 1) return;
      e.preventDefault();
      void paste();
    },
    [paste],
  );

  const statusLine =
    status.kind === "retrying"
      ? `${status.message} reconnecting (${status.attempt}/5)`
      : status.kind === "closed"
        ? status.message
        : null;

  return (
    <div className="bg-surface flex h-full w-full flex-col overflow-hidden">
      {(statusLine || searchOpen) && (
        <div className="border-outline-variant bg-surface-container-low flex shrink-0 items-center gap-1 border-b px-2 py-1">
          {statusLine && (
            <>
              <Plug size={11} className="text-on-surface-variant shrink-0" />
              <span
                className={cn(
                  "font-ui text-on-surface-variant text-label min-w-0 flex-1",
                  status.kind === "closed" ? "line-clamp-2 wrap-anywhere" : "truncate",
                )}
              >
                {statusLine}
              </span>
              {status.kind === "closed" && (
                <Button
                  variant="primary"
                  size="sm"
                  className="flex h-5 shrink-0 items-center gap-1 px-1.5"
                  onClick={reconnect}
                >
                  <RotateCw size={11} />
                  Reconnect
                </Button>
              )}
            </>
          )}
          {searchOpen && (
            <div className="flex shrink-0 items-center gap-1">
              <Search size={11} className="text-on-surface-variant" />
              <input
                ref={searchInputRef}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  findNext(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (e.shiftKey) findPrevious(searchTerm);
                    else findNext(searchTerm);
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setSearchOpen(false);
                    termRef.current?.focus();
                  }
                }}
                placeholder="Find in scrollback"
                aria-label="Find in scrollback"
                className="rounded-control border-outline-variant bg-surface-container-lowest font-ui text-on-surface focus-visible:ring-primary text-label w-44 border px-1 py-0 outline-none focus-visible:ring-2 focus-visible:ring-inset"
              />
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                aria-label="Find previous"
                onClick={() => findPrevious(searchTerm)}
              >
                <ChevronUp size={11} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                aria-label="Find next"
                onClick={() => findNext(searchTerm)}
              >
                <ChevronDown size={11} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-5 w-5 p-0"
                aria-label="Close search"
                onClick={() => {
                  setSearchOpen(false);
                  termRef.current?.focus();
                }}
              >
                <X size={11} />
              </Button>
            </div>
          )}
        </div>
      )}

      <div
        ref={paneRef}
        className="relative min-h-0 flex-1 p-1"
        onAuxClick={onAuxClick}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onContextMenu={(e) => {
          e.preventDefault();
          void paste();
        }}
      >
        <div ref={attachHost} className="h-full w-full" />
        {linkTip && (
          <div
            role="tooltip"
            className="border-outline-variant bg-inverse-surface rounded-control font-ui text-inverse-on-surface text-label z-tooltip pointer-events-none absolute max-w-80 border px-2 py-1 break-all shadow-(--k-shadow-tooltip)"
            style={{ left: linkTip.left, top: linkTip.top }}
          >
            {linkTip.url}
          </div>
        )}
      </div>

      <ExtraKeys armed={armed} onToggle={toggleModifier} onKey={pressKey} onPaste={() => void paste()} />

      <span className="sr-only">
        Font size {fontSize} of {MIN_FONT_SIZE} to {MAX_FONT_SIZE}, default {DEFAULT_FONT_SIZE}
      </span>
      {confirmDialog}
    </div>
  );
}
