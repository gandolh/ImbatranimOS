import { Lock, LogOut, type LucideIcon } from "lucide-react";
import { useAuthStore } from "../../../modules/auth/store/authStore";
import { localSignOut } from "../../../modules/auth/api/authApi";
import { clearLayout, useWindowStore } from "../../store/windowStore";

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

/** Ends the session: the windows and their saved layout go, then the page reloads to sign-in. */
export function logOff(): void {
  useWindowStore.setState({ windows: [] });
  clearLayout();
  useAuthStore.getState().resetToLoggedOut();
  void localSignOut().finally(() => window.location.reload());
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
