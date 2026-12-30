import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuthStore } from "./store/authStore";
import { flushPrefs, flushPrefsKeepalive, hydratePrefs } from "../../lib/prefs";
import { rehydrateDotfileStores } from "../../shared/store/dotfiles";
import { queryClient } from "../../lib/queryClient";
import { checkOldDataAtSignIn } from "../../shared/store/oldDataStore";
import { tellAboutRestore } from "../../shared/lib/restoreNotice";
import { AuthShell } from "./AuthShell";
import { ScreenCover, SignedOutScreen } from "./SessionScreens";
import { SUBMIT } from "./LocalScreens";
import { Button } from "../../shared/components/ui";

/** The waits between reads of the settings; the last one repeats. */
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];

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
 * hydration is both necessary and possible. The desktop waits for that read:
 * opened on defaults, its next change would write them over the real settings.
 *
 * A sign-in that comes back over the desktop also makes the reads that failed
 * again: the windows were kept, and their errors would stay with them.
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
  const [failures, setFailures] = useState(0);
  const tryNow = useRef<() => void>(() => undefined);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(
    () =>
      useAuthStore.subscribe((now, before) => {
        // Log off forgets `everAuthenticated`: the next desktop is new and reads for itself.
        if (!now.authenticated || before.authenticated || !before.everAuthenticated) return;
        void queryClient.refetchQueries(
          { type: "active", predicate: (query) => query.state.status === "error" },
          // A read that is under way has its own second try.
          { cancelRefetch: false },
        );
      }),
    [],
  );

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    // True during a read, and from the one that works on: there is nothing left to try.
    let reading = false;
    let failed = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      if (reading) return;
      reading = true;
      clearTimeout(timer);
      void hydratePrefs().then(
        async () => {
          // Settings were read: a store that can't take them must not keep the desktop shut.
          await rehydrateDotfileStores().catch((err: unknown) => {
            // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
            console.error("[settings] could not read a stored value", err);
          });
          if (cancelled) return;
          window.removeEventListener("online", read);
          setPrefsReady(true);
          void checkOldDataAtSignIn();
          void tellAboutRestore();
        },
        () => {
          if (cancelled) return;
          reading = false;
          failed += 1;
          setFailures(failed);
          timer = setTimeout(read, RETRY_DELAYS_MS[Math.min(failed, RETRY_DELAYS_MS.length) - 1]);
        },
      );
    };
    tryNow.current = read;
    window.addEventListener("online", read);
    flushPrefs();
    read();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("online", read);
      setFailures(0);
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
  // Until the desktop has been there, there is nothing to keep under a cover.
  if (!authenticated && (!everAuthenticated || !prefsReady)) {
    return <SignedOutScreen />;
  }
  if (!prefsReady) {
    const stuck = failures >= 2;
    return (
      <AuthShell
        title="Starting up…"
        subtitle={stuck ? "Your settings didn't load. Trying again…" : "Reading your settings."}
      >
        {stuck ? (
          <Button variant="primary" className={SUBMIT} onClick={() => tryNow.current()}>
            Try now
          </Button>
        ) : null}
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
