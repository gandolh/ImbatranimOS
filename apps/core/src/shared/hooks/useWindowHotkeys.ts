import { useMemo } from "react";
import {
  nextSnapState,
  nextWorkspace,
  topVisibleWindowId,
  useWindowStore,
  WORKSPACE_IDS,
  type SnapKeyDirection,
  type WorkspaceId,
} from "../store/windowStore";
import { useDocumentedShortcuts, useRegisteredHotkeys } from "./useRegisteredHotkeys";
import { useGlobalHotkeys } from "./useGlobalHotkeys";

/**
 * Keyboard window management (4c; extended by workspaces and the window management parity 2 work).
 *
 * Shortcut map (chosen to avoid browser conflicts):
 *   Alt+Tab              — the visual switcher, owned by AltTabSwitcher (104)
 *   Mod+W                — close focused window
 *   Mod+M                — hide (minimise) focused window
 *   Mod+Enter            — toggle maximize / restore focused window; one that is full screen only leaves that
 *   Ctrl+Alt+←/→         — previous / next workspace
 *   Ctrl+1…4             — jump to workspace N, as macOS's Control-1…4 for Spaces. Literally Ctrl on
 *                          every system: Cmd+1…9 is the Mac browsers' tab key. Browsers don't reserve
 *                          their tab-choosing keys, so a cancelled keydown keeps it (brief 130)
 *   Ctrl+Alt+1…4         — the same, the binding the pips promised first
 *   Ctrl+Alt+Shift+1…4   — carry the focused window to workspace N and follow
 *   Mod+Alt+Shift+arrows — keyboard snapping (Windows semantics by sequence).
 *                          NOT mod+alt+arrows: off a mac `mod` IS ctrl, which
 *                          collides with the shipped workspace arrows above.
 *                          On a full-screen window down leaves full screen and the others do nothing.
 *   Ctrl+Alt+D           — show desktop (toggle)
 *
 * All actions dispatch through existing windowStore methods.
 */
export function useWindowHotkeys(): void {
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const hideWindow = useWindowStore((s) => s.hideWindow);
  const maximizeWindow = useWindowStore((s) => s.maximizeWindow);
  const restoreWindow = useWindowStore((s) => s.restoreWindow);
  const getCandidates = () => {
    const { windows, activeWorkspace } = useWindowStore.getState();
    return windows.filter((w) => w.isVisible && w.workspaceId === activeWorkspace);
  };

  const bindings = useMemo(
    () => ({
      close: () => {
        const focusedId = topVisibleWindowId();
        if (focusedId) closeWindow(focusedId);
      },

      minimise: () => {
        const focusedId = topVisibleWindowId();
        if (focusedId) hideWindow(focusedId);
      },

      prevWorkspace: () => {
        const { activeWorkspace, setActiveWorkspace } = useWindowStore.getState();
        setActiveWorkspace(nextWorkspace(activeWorkspace, -1));
      },

      nextWorkspace: () => {
        const { activeWorkspace, setActiveWorkspace } = useWindowStore.getState();
        setActiveWorkspace(nextWorkspace(activeWorkspace, 1));
      },

      maximise: () => {
        const focusedId = topVisibleWindowId();
        if (!focusedId) return;
        const focused = getCandidates().find((w) => w.id === focusedId);
        if (!focused) return;
        if (focused.fullScreen) {
          useWindowStore.getState().setFullScreen(focused.id, false);
        } else if (focused.isMaximized) {
          restoreWindow(focused.id);
        } else {
          maximizeWindow(focused.id);
        }
      },

      snapKey: (dir: SnapKeyDirection) => {
        const focusedId = topVisibleWindowId();
        if (!focusedId) return;
        const focused = getCandidates().find((w) => w.id === focusedId);
        if (!focused) return;
        const store = useWindowStore.getState();
        if (focused.fullScreen) {
          if (dir === "down") store.setFullScreen(focusedId, false);
          return;
        }
        const action = nextSnapState(focused, dir);
        switch (action.type) {
          case "snap":
            store.snapWindow(focusedId, action.region);
            break;
          case "maximize":
            store.maximizeWindow(focusedId);
            break;
          case "restore":
            store.restoreWindow(focusedId);
            break;
          case "unsnap":
            store.unsnap(focusedId);
            break;
          case "minimize":
            store.hideWindow(focusedId);
            break;
          case "none":
            break;
        }
      },

      showDesktop: () => {
        useWindowStore.getState().toggleShowDesktop();
      },

      jumpToWorkspace: (id: WorkspaceId) => {
        useWindowStore.getState().setActiveWorkspace(id);
      },

      carryToWorkspace: (id: WorkspaceId) => {
        const focusedId = topVisibleWindowId();
        if (!focusedId) return;
        useWindowStore.getState().moveWindowToWorkspace(focusedId, id);
      },
    }),
    [closeWindow, hideWindow, maximizeWindow, restoreWindow],
  );

  useGlobalHotkeys(
    useMemo(() => {
      const digits: Record<string, () => void> = {};
      for (const id of WORKSPACE_IDS) {
        digits[`ctrl+${id}`] = () => bindings.jumpToWorkspace(id);
        digits[`ctrl+alt+${id}`] = () => bindings.jumpToWorkspace(id);
        digits[`ctrl+alt+shift+${id}`] = () => bindings.carryToWorkspace(id);
      }
      return digits;
    }, [bindings]),
  );

  useDocumentedShortcuts([
    {
      id: "workspace.jump",
      keys: "ctrl+1…4",
      alsoKeys: ["ctrl+alt+1…4"],
      description: "Jump to workspace 1 to 4",
      scope: "Window management",
      note: "The desktop keeps these keys inside a Linux window too, so an app's own Ctrl+1…4 doesn't reach it",
    },
    {
      id: "workspace.carry",
      keys: "ctrl+alt+shift+1…4",
      description: "Carry the focused window to workspace 1 to 4 and follow it",
      scope: "Window management",
    },
  ]);

  useRegisteredHotkeys([
    {
      id: "window.close",
      keys: "mod+w",
      description: "Close the focused window",
      scope: "Window management",
      note: "In a browser tab this closes the tab. In full screen with the keyboard held, or in the installed app's window, it reaches the desktop",
      handler: bindings.close,
    },
    {
      id: "window.minimise",
      keys: "mod+m",
      description: "Minimise the focused window",
      scope: "Window management",
      handler: bindings.minimise,
    },
    {
      id: "window.maximise",
      keys: "mod+enter",
      description: "Maximise or restore the focused window",
      scope: "Window management",
      handler: bindings.maximise,
    },
    {
      id: "workspace.prev",
      keys: "ctrl+alt+left",
      description: "Go to the previous workspace",
      scope: "Window management",
      handler: bindings.prevWorkspace,
    },
    {
      id: "workspace.next",
      keys: "ctrl+alt+right",
      description: "Go to the next workspace",
      scope: "Window management",
      handler: bindings.nextWorkspace,
    },
    {
      id: "window.snap-left",
      keys: "mod+alt+shift+left",
      description: "Snap the focused window toward the left",
      scope: "Window management",
      handler: () => bindings.snapKey("left"),
    },
    {
      id: "window.snap-right",
      keys: "mod+alt+shift+right",
      description: "Snap the focused window toward the right",
      scope: "Window management",
      handler: () => bindings.snapKey("right"),
    },
    {
      id: "window.snap-up",
      keys: "mod+alt+shift+up",
      description: "Snap the focused window upward (half → quarter → maximised)",
      scope: "Window management",
      handler: () => bindings.snapKey("up"),
    },
    {
      id: "window.snap-down",
      keys: "mod+alt+shift+down",
      description: "Snap the focused window downward (maximised → restore → minimise)",
      scope: "Window management",
      handler: () => bindings.snapKey("down"),
    },
    {
      id: "window.show-desktop",
      keys: "ctrl+alt+d",
      description: "Show the desktop (press again to bring the windows back)",
      scope: "Window management",
      handler: bindings.showDesktop,
    },
  ]);
}
