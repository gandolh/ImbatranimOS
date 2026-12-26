import { desktopSessionId } from "@imbatranim/ui";
import { api } from "../../../lib/axios";

/** A log off doesn't wait longer than this for the desktop's end. */
const END_TIMEOUT_MS = 5_000;

/**
 * Who is signed in.
 *
 * The machine has one sign-in of its own (the only one since
 * the move off Ward): a single owner, a password chosen on first run, and a session
 * cookie. `GET /identity` says whether the machine is claimed yet; `GET /me`
 * is the session probe.
 */

export interface Session {
  /** Stable for the owner. */
  subject: string;
  username: string;
}

export interface AuthStatus {
  authenticated: boolean;
  session: Session | null;
}

/** Probe the session through the backend's own guarded surface. */
export async function getStatus(): Promise<AuthStatus> {
  try {
    const res = await api.get<{ user: Session }>("/me");
    return { authenticated: true, session: res.data.user };
  } catch {
    return { authenticated: false, session: null };
  }
}

/** Whether an owner exists, and whether claiming needs the operator's token. */
export interface Identity {
  setUp: boolean;
  setupTokenRequired: boolean;
}

/** Public: asked before anybody is signed in. */
export async function getIdentity(): Promise<Identity> {
  const res = await api.get<Identity>("/identity");
  return res.data;
}

/** The message the backend gave, for showing under a form. */
export function errorMessage(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: unknown } } }).response?.data;
  const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
  return typeof message === "string" && message ? message : fallback;
}

/** Claim an unclaimed machine: the owner's name, password and, if required, the setup token. */
export async function localSetup(input: { username: string; password: string; setupToken?: string }): Promise<void> {
  await api.post("/identity/local/setup", input);
}

export async function localSignIn(password: string): Promise<void> {
  await api.post("/identity/local/sign-in", { password });
}

/**
 * Ends this tab's desktop, its shells and Linux apps, then the sign-in: without it the server keeps the desktop for the
 * next tab. The order matters, since only a signed-in tab may end one.
 */
export async function localSignOut(): Promise<void> {
  await api.delete(`/desktop-sessions/${desktopSessionId()}`, { timeout: END_TIMEOUT_MS }).catch(() => undefined);
  await api.post("/identity/local/sign-out");
}

export async function localChangePassword(current: string, next: string): Promise<void> {
  await api.post("/identity/local/password", { current, next });
}
