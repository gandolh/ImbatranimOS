import { Button } from "../../shared/components/ui";
import { AuthShell } from "./AuthShell";
import { localSignOut } from "./api/authApi";
import { LocalSetupScreen, LocalSignInScreen, SUBMIT } from "./LocalScreens";
import { useAuthStore } from "./store/authStore";

/**
 * The pre-desktop and suspended states, all rendered in the same panel: the
 * screen cover, and the signed-out screen (first-run setup or sign-in).
 */

/**
 * The screen cover. **This is a privacy screen, not a lock**, and the copy says
 * so rather than implying otherwise.
 *
 * Dismissing it asks only that the session is still live. Re-proving the
 * password would be a real lock; the cover exists to keep a live terminal,
 * unsaved buffers and open windows across a walk away from the machine.
 */
export function ScreenCover({ onDismiss }: { onDismiss: () => void }) {
  const session = useAuthStore((s) => s.session);

  return (
    <AuthShell
      title="Screen covered"
      subtitle={
        session
          ? `Signed in as ${session.username}. Anyone at this machine can uncover the screen. It hides your work, it does not protect it.`
          : "Anyone at this machine can uncover the screen. It hides your work, it does not protect it."
      }
    >
      <div className="flex flex-col gap-2">
        {/* The same button as sign-in's Sign in; Log off is a link, a 44 px row under a finger. */}
        <Button variant="primary" className={SUBMIT} onClick={onDismiss}>
          Uncover
        </Button>
        <button
          type="button"
          className="font-content text-on-surface-variant focus-visible:ring-primary text-label touch:min-h-target text-center underline outline-none focus-visible:ring-2 focus-visible:ring-inset"
          onClick={() => void localSignOut().finally(() => window.location.reload())}
        >
          Log off instead
        </button>
      </div>
    </AuthShell>
  );
}

/** Nobody is signed in: the first-run setup on an unclaimed machine, else the sign-in. */
export function SignedOutScreen() {
  const identity = useAuthStore((s) => s.identity);
  return identity?.setUp === false ? (
    <LocalSetupScreen tokenRequired={identity.setupTokenRequired} />
  ) : (
    <LocalSignInScreen />
  );
}
