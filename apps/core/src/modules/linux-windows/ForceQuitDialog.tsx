import { ConfirmDialog } from "@imbatranim/ui";
import { LINUX_APP_PREFIX } from "./kind";
import { forceQuitLinuxApp, linuxAppName } from "./launchers";
import { useLinuxWindowsStore } from "./linuxWindowsStore";

/**
 * The question before a Linux app is ended by force: about an app that didn't
 * answer after its × was pressed, or from the taskbar menu. One at a time, the
 * oldest first. An app that answers after all, or whose window goes, takes its
 * question away (the connection does that).
 */
export function ForceQuitDialog() {
  const ask = useLinuxWindowsStore((s) => s.forceQuits[0]);
  const app = useLinuxWindowsStore((s) => (ask ? s.byWindow[ask.windowId]?.appId : undefined));
  const windows = useLinuxWindowsStore((s) =>
    ask ? Object.values(s.byWindow).filter((t) => t.pid === ask.pid && t.parent === null).length : 0,
  );
  const endForceQuit = useLinuxWindowsStore((s) => s.endForceQuit);
  if (!ask) return null;

  const { pid, why } = ask;
  const name = linuxAppName(LINUX_APP_PREFIX + (app ?? ""));
  const lost = "Unsaved work in it is lost." + (windows > 1 ? ` This closes its ${windows} windows.` : "");
  return (
    <ConfirmDialog
      key={pid}
      open
      title={why === "hangs" ? `${name} isn't responding` : `Force quit ${name}?`}
      message={why === "hangs" ? `You can wait, or force it to quit. ${lost}` : lost}
      confirmLabel="Force quit"
      cancelLabel={why === "hangs" ? "Wait" : "Cancel"}
      destructive
      onConfirm={() => {
        endForceQuit(pid);
        void forceQuitLinuxApp(pid, name);
      }}
      onCancel={() => endForceQuit(pid)}
    />
  );
}
