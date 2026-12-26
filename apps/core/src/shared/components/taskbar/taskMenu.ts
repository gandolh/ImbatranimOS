import type { ComponentProps } from "react";
import { useWindowStore, type WorkspaceId } from "../../store/windowStore";
import { launchLinuxApp, linuxLauncherActions } from "../../../modules/linux-windows/launchers";
import { useLinuxWindowsStore } from "../../../modules/linux-windows/linuxWindowsStore";
import type { TaskbarContextMenu } from "./TaskbarContextMenu";

/** The window a task menu is for, as the strip and the windows sheet list it. */
export type TaskMenuWindow = {
  id: string;
  appId: string;
  title: string;
  workspaceId: WorkspaceId;
  isMaximized: boolean;
};

/**
 * What the menu did: `dismissed` (nothing chosen), `stays` (minimise, close or move: the window keeps or loses its
 * row) or `forward` (maximise, restore or a launcher action: the window comes to the front; or a force quit, whose
 * question comes up over the desktop).
 */
export type TaskMenuOutcome = "dismissed" | "stays" | "forward";

export type TaskMenuProps = Omit<ComponentProps<typeof TaskbarContextMenu>, "x" | "y">;

const isFullScreen = (id: string) => useWindowStore.getState().windows.some((w) => w.id === id && w.fullScreen);

/** Builds a window's task menu, one way for the strip and the windows sheet, so the two can't drift. */
export function useTaskMenu(): (win: TaskMenuWindow, done: (outcome: TaskMenuOutcome) => void) => TaskMenuProps {
  const hideWindow = useWindowStore((s) => s.hideWindow);
  const maximizeWindow = useWindowStore((s) => s.maximizeWindow);
  const restoreWindow = useWindowStore((s) => s.restoreWindow);
  const setFullScreen = useWindowStore((s) => s.setFullScreen);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const moveWindowToWorkspace = useWindowStore((s) => s.moveWindowToWorkspace);
  const askForceQuit = useLinuxWindowsStore((s) => s.askForceQuit);

  return (win, done) => ({
    windowTitle: win.title,
    appActions: linuxLauncherActions(win.appId).map((a) => ({
      label: a.name,
      onSelect: () => {
        void launchLinuxApp(win.appId, a.id);
        done("forward");
      },
    })),
    currentWorkspace: win.workspaceId,
    isMaximized: win.isMaximized || isFullScreen(win.id),
    onMoveToWorkspace: (id: WorkspaceId) => {
      moveWindowToWorkspace(win.id, id);
      done("stays");
    },
    onToggleMaximize: () => {
      if (isFullScreen(win.id)) setFullScreen(win.id, false);
      else if (win.isMaximized) restoreWindow(win.id);
      else maximizeWindow(win.id);
      done("forward");
    },
    onMinimize: () => {
      hideWindow(win.id);
      done("stays");
    },
    onClose: () => {
      closeWindow(win.id);
      done("stays");
    },
    onForceQuit: useLinuxWindowsStore.getState().byWindow[win.id]?.pid
      ? () => {
          askForceQuit(win.id, "asked");
          done("forward");
        }
      : undefined,
    onDismiss: () => done("dismissed"),
  });
}
