import { useEffect, useRef, useState } from "react";
import { Taskbar } from "./shared/components/taskbar";
import { Desktop } from "./shared/components/desktop";
import { useCurrentWallpaper } from "./shared/store/wallpaperStore";
import { setMinSizeResolver, useWindowStore } from "./shared/store/windowStore";
import { APP_REGISTRY } from "./manifest";
import { usePaletteStore } from "./shared/store/paletteStore";
import { useAppearanceStore, applyAppearance, watchSystemMode } from "./shared/store/appearanceStore";
import { ToastHost } from "./shared/components/notifications";
import { BackgroundServices } from "./shared/components/BackgroundServices";
import { LinuxWindowsService } from "./modules/linux-windows/LinuxWindowsService";
import { useDocumentedShortcuts, useRegisteredHotkeys } from "./shared/hooks/useRegisteredHotkeys";
import { ShortcutsOverlay } from "./shared/components/shortcuts/ShortcutsOverlay";
import { PowerDialog } from "./shared/components/power/PowerDialog";
import { AltTabSwitcher } from "./shared/components/switcher/AltTabSwitcher";
import { useWindowHotkeys } from "./shared/hooks/useWindowHotkeys";
import { useIdleLock } from "./shared/hooks/useIdleLock";
import { runStartupApps, startupHasRun } from "./shared/lib/startup";
import { copyDesktop, restoreDesktop } from "./shared/lib/leftDesktop";
import { FilePortalHost } from "./system/filePortal";
import { OldDataNoticeHost } from "./shared/components/OldDataNotice";
import { loadMarketplace } from "./shared/registry/marketplace";
import { lazyPart } from "./shared/components/lazyPart";
import { keyboardUp, startKeyboardWatch, subscribeKeyboard } from "./shared/lib/keyboardUp";

const CommandPalette = lazyPart("Search", () =>
  import("./shared/components/CommandPalette").then((m) => m.CommandPalette),
);

export function App() {
  const wallpaper = useCurrentWallpaper();
  const theme = useAppearanceStore((s) => s.theme);
  const mode = useAppearanceStore((s) => s.mode);
  const accents = useAppearanceStore((s) => s.accents);
  const paletteOpen = usePaletteStore((s) => s.open);
  const setPaletteOpen = usePaletteStore((s) => s.setOpen);
  const openPalette = usePaletteStore((s) => s.openPalette);
  const [paletteMounted, setPaletteMounted] = useState(paletteOpen);
  if (paletteOpen && !paletteMounted) setPaletteMounted(true);

  useEffect(() => {
    applyAppearance({ theme, mode, accents });
  }, [theme, mode, accents]);

  useEffect(() => watchSystemMode(), []);

  const firstListing = useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    const listing = loadMarketplace();
    listing.catch(() => undefined);
    firstListing.current = listing;
  }, []);

  useRegisteredHotkeys([
    {
      id: "global.palette",
      keys: "mod+k",
      description: "Open the command palette",
      scope: "Global",
      handler: () => openPalette(),
    },
  ]);

  useDocumentedShortcuts([
    {
      id: "editing.save",
      keys: "mod+s",
      description: "Save the document in the focused editor",
      scope: "Editing",
    },
    {
      id: "editing.find-in-files",
      keys: "mod+shift+f",
      description: "Find in files, in Code Editor",
      scope: "Editing",
      note: "Only while a Code Editor window has focus",
    },
    {
      id: "editing.goto-line",
      keys: "mod+g",
      description: "Go to line, in Code Editor",
      scope: "Editing",
      note: "Only while the code editor itself has focus",
    },
    {
      id: "editing.markdown-format",
      keys: "mod+b",
      description: "Format the selection in a Markdown file in Notepad (also mod+I, mod+K, mod+E, mod+shift+1-3/7-9)",
      scope: "Editing",
      note: "Only while a Markdown file in Notepad has the text cursor",
    },
    {
      id: "files.verbs",
      keys: "f2 · del · mod+c/x/v/a",
      description: "Rename, delete, copy, cut, paste and select all, in File Manager",
      scope: "Editing",
      note: "Only while the File Manager file list has focus",
    },
    {
      id: "files.range-select",
      keys: "shift+click · shift+arrows",
      description: "Extend the selection to a range, in File Manager",
      scope: "Editing",
      note: "Only while the File Manager file list has focus",
    },
    {
      id: "files.search",
      keys: "mod+f",
      description: "Search the current folder, in File Manager",
      scope: "Editing",
      note: "Only while a File Manager window has focus",
    },
    {
      id: "files.toggle-hidden",
      keys: "mod+h",
      description: "Show or hide hidden files, in File Manager",
      scope: "Editing",
      note: "Only while a File Manager window has focus",
    },
  ]);

  const persistLayout = useWindowStore((s) => s.persistLayout);
  /** A new tab takes no press until it knows whether it goes on with a desktop that was left. */
  const [restored, setRestored] = useState(startupHasRun);

  useEffect(() => {
    setMinSizeResolver((appId) => APP_REGISTRY.find((a) => a.id === appId)?.minSize ?? { width: 240, height: 180 });
    void restoreDesktop().then(() => {
      setRestored(true);
      return runStartupApps(firstListing.current ?? undefined);
    });
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        useWindowStore.getState().reflowToViewport();
      }, 200);
    };
    // The keyboard state goes first, so the reflow after a resize reads the taskbar's height for the new state.
    const stopKeyboard = startKeyboardWatch();
    const offKeyboard = subscribeKeyboard(() => {
      document.documentElement.toggleAttribute("data-keyboard", keyboardUp());
      onResize();
    });
    window.addEventListener("resize", onResize);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      offKeyboard();
      stopKeyboard();
      document.documentElement.removeAttribute("data-keyboard");
    };
  }, []);

  const persistTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const schedule = () => {
      if (persistTimer.current !== undefined) clearTimeout(persistTimer.current);
      persistTimer.current = setTimeout(() => {
        persistTimer.current = undefined;
        persistLayout();
        copyDesktop();
      }, 500);
    };
    schedule();
    const unsubscribe = useWindowStore.subscribe((state, prev) => {
      if (state.windows !== prev.windows || state.activeWorkspace !== prev.activeWorkspace) schedule();
    });

    return () => {
      unsubscribe();
      if (persistTimer.current !== undefined) clearTimeout(persistTimer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const flush = () => {
      if (persistTimer.current !== undefined) {
        clearTimeout(persistTimer.current);
        persistTimer.current = undefined;
      }
      persistLayout();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      flush();
      copyDesktop();
    };
    const onPageHide = () => {
      flush();
      copyDesktop(true);
    };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useWindowHotkeys();
  useIdleLock();

  return (
    <div className="bg-surface relative h-dvh w-screen overflow-hidden" inert={!restored || undefined}>
      <Desktop wallpaper={wallpaper} />
      <Taskbar />
      <ToastHost />
      <FilePortalHost />
      <OldDataNoticeHost />
      <BackgroundServices />
      {restored && <LinuxWindowsService />}
      <ShortcutsOverlay />
      <PowerDialog />
      <AltTabSwitcher />
      {paletteMounted && <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
