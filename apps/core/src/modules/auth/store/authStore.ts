import { create } from "zustand";
import { getIdentity, getStatus, type Identity, type Session } from "../api/authApi";

interface AuthState {
  /** True once the initial probe has completed (avoids a flash of the cover). */
  ready: boolean;
  authenticated: boolean;
  /** The signed-in person, for the shell to render. Null when nobody is. */
  session: Session | null;
  /**
   * The screen is covered. Distinct from `!authenticated` on purpose: covering
   * must not end anything — the desktop stays mounted, PTY sockets stay open,
   * dirty buffers survive.
   */
  locked: boolean;
  /**
   * True once THIS TAB has shown the desktop. It is what lets a later 401 be an
   * overlay over still-mounted windows instead of a full teardown — and it
   * leaks nothing, because everything beneath the overlay was already on this
   * screen before the session ended.
   */
  everAuthenticated: boolean;
  /** Whether the machine is claimed yet. Null until the first probe answers. */
  identity: Identity | null;
  /** Re-probe the backend (the source of truth). */
  refresh: () => Promise<void>;
  /** Optimistically flip authentication (e.g. on a 401 => cover the screen). */
  setAuthenticated: (value: boolean) => void;
  lock: () => void;
  unlock: () => void;
  /** Explicit sign-out: back to the full pre-desktop experience. */
  resetToLoggedOut: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  ready: false,
  authenticated: false,
  session: null,
  locked: false,
  everAuthenticated: false,
  identity: null,
  refresh: async () => {
    const [status, identity] = await Promise.all([getStatus(), getIdentity().catch(() => null)]);
    set((prev) => ({
      identity: identity ?? prev.identity,
      ready: true,
      authenticated: status.authenticated,
      session: status.session,
      everAuthenticated: prev.everAuthenticated || status.authenticated,
    }));
  },
  setAuthenticated: (value) =>
    set((prev) => ({
      authenticated: value,
      everAuthenticated: prev.everAuthenticated || value,
    })),
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false }),
  resetToLoggedOut: () =>
    set({
      authenticated: false,
      session: null,
      locked: false,
      everAuthenticated: false,
    }),
}));

/** True while a desktop that was signed in isn't any more. */
export function isSignedOut(): boolean {
  const s = useAuthStore.getState();
  return s.everAuthenticated && !s.authenticated;
}

/**
 * True while the shell is visually suspended behind the cover — the one
 * question every keyboard chokepoint asks. A hidden desktop must
 * eat no keys: a stray Delete may not remove a file nobody can see.
 */
export function isShellSuspended(): boolean {
  return useAuthStore.getState().locked || isSignedOut();
}
