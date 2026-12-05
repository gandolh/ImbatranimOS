import { useEffect, useState, type ReactNode } from "react";
import { useAuthStore } from "./store/authStore";
import { flushPrefs, flushPrefsKeepalive, hydratePrefs } from "../../lib/prefs";
import { rehydrateDotfileStores } from "../../shared/store/dotfiles";
import { checkOldDataAtSignIn } from "../../shared/store/oldDataStore";
import { AuthShell } from "./AuthShell";
import { ScreenCover, SignedOutScreen } from "./SessionScreens";

/**
 * Gates the entire desktop, in two regimes:
 *
 * **Before this tab's first sign-in** only the start-up, setup and sign-in
 * screens exist; nothing desktop-shaped mounts or fetches.
 *
 * **After** (`everAuthenticated`), locking and session loss become an OPAQUE
 * OVERLAY over the still-mounted desktop instead of a teardown. That is the
 * whole point: unmounting closed the Terminal's socket (the backend kills the
 * pty on close), discarded every dirty editor buffer, and reset every window's
 * state — fifteen idle minutes cost real work. The tree beneath the overlay is
 * `visibility:hidden` + `inert` + `aria-hidden`, so nothing paints, nothing
 * focuses, and a screen reader cannot walk it; the keyboard chokepoints gate on
 * `isShellSuspended()` besides. Explicit sign-out still tears everything down —
 * walking away on purpose means the screen owes you nothing.
 *
 * It is also where the dotfiles are hydrated: `/api/prefs` is behind
 * the session guard, so the transition into `authenticated` is the one moment
 * hydration is both necessary and possible.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const ready = useAuthStore((s) => s.ready);
  const authenticated = useAuthStore((s) => s.authenticated);
  const locked = useAuthStore((s) => s.locked);
  const everAuthenticated = useAuthStore((s) => s.everAuthenticated);
  const refresh = useAuthStore((s) => s.refresh);
  const setAuthenticated = useAuthStore((s) => s.setAuthenticated);
  const unlock = useAuthStore((s) => s.unlock);

  const [prefsReady, setPrefsReady] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    flushPrefs();
    void hydratePrefs()
      .then(() => rehydrateDotfileStores())
      .then(() => {
        if (cancelled) return;
        setPrefsReady(true);
        void checkOldDataAtSignIn();
      });
    return () => {
      cancelled = true;
    };
  }, [authenticated]);

  useEffect(() => {
    const flush = () => flushPrefsKeepalive();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setAuthenticated(false);
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, [setAuthenticated]);

  if (!ready) {
    return (
      <AuthShell title="Starting up…" subtitle="Checking your session.">
        {null}
      </AuthShell>
    );
  }
  if (!authenticated && !everAuthenticated) {
    return <SignedOutScreen />;
  }
  if (!prefsReady) {
    return (
      <AuthShell title="Starting up…" subtitle="Reading your settings.">
        {null}
      </AuthShell>
    );
  }

  const suspended = locked || !authenticated;

  return (
    <>
      <div
        className="h-full w-full"
        style={suspended ? { visibility: "hidden" } : undefined}
        inert={suspended || undefined}
        aria-hidden={suspended || undefined}
      >
        {children}
      </div>
      {suspended && (
        <div className="z-lock fixed inset-0">
          {authenticated ? (
            <ScreenCover
              onDismiss={() => {
                unlock();
                void refresh();
              }}
            />
          ) : (
            <SignedOutScreen />
          )}
        </div>
      )}
    </>
  );
}
