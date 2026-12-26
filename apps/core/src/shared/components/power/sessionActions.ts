import { Lock, LogOut, type LucideIcon } from "lucide-react";
import { useAuthStore } from "../../../modules/auth/store/authStore";
import { localSignOut } from "../../../modules/auth/api/authApi";
import { draftsDropped } from "../../../lib/drafts";
import { clearLayout, topVisibleWindowId, useWindowStore } from "../../store/windowStore";
import { focusIntoWindowSoon } from "../window/focusIntoWindow";

export type SessionAction = {
  id: "cover" | "log-off";
  label: string;
  icon: LucideIcon;
  run: () => void;
};

/** Hides the desktop behind the cover screen; the session and its windows stay. */
export function coverScreen(): void {
  useAuthStore.getState().lock();
}

/** The windows and their saved layout go, their places are kept for the next session, then the page reloads to sign-in. */
function endSession(): void {
  try {
    useWindowStore.getState().rememberPlaces();
  } catch {
    // A place that can't be kept must not stop the log-off: the app's next window opens where it did before.
  }
  useWindowStore.setState({ windows: [] });
  clearLayout();
  useAuthStore.getState().resetToLoggedOut();
  const signOut = () => localSignOut().finally(() => window.location.reload());
  // A text answered "Don't save" has its draft deleted with this session, and signing out ends that.
  const dropped = draftsDropped();
  void (dropped ? dropped.then(signOut) : signOut());
}

/**
 * Ends the session. A window with unsaved work asks first, one after another, and nothing closes before the
 * last answer: a "Cancel" or a save that fails keeps the desktop.
 */
export function logOff(): void {
  const answer = useWindowStore.getState().askUnsaved();
  if (typeof answer === "boolean") {
    if (answer) endSession();
    return;
  }
  void answer.then((ok) => {
    if (ok) {
      endSession();
      return;
    }
    const front = topVisibleWindowId();
    if (front) focusIntoWindowSoon(front);
  });
}

/** The two ways out of the desktop, in the words and icons Start's foot band and the power dialog share. */
export const SESSION_ACTIONS: readonly SessionAction[] = [
  { id: "cover", label: "Cover screen", icon: Lock, run: coverScreen },
  { id: "log-off", label: "Log off", icon: LogOut, run: logOff },
];

export function sessionAction(id: SessionAction["id"]): SessionAction {
  const found = SESSION_ACTIONS.find((a) => a.id === id);
  if (!found) throw new Error(`no session action ${id}`);
  return found;
}
