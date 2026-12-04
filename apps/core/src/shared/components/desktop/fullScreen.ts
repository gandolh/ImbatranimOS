/**
 * Full screen with the keyboard held (brief 130). In a browser tab Ctrl+W, Ctrl+T and Ctrl+Tab belong to the
 * browser; in full screen the page started itself, Chromium's Keyboard Lock API passes them, and the keys the
 * system allows (Alt+Tab, Esc), to the page, so Mod+W closes the focused window and Alt+Tab opens the desktop's
 * switcher. Holding Esc for 2 s leaves. Firefox and Safari have no lock; their full screen still lets the tab keys
 * through. See wiki/browser-key-limits.md.
 */

type KeyboardLock = { lock: (keys?: string[]) => Promise<void>; unlock: () => void };

function keyboardLock(): KeyboardLock | undefined {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

/** False where the page can't go full screen, as on an iPhone: the menu row is hidden. */
export function canFullScreen(): boolean {
  return typeof document !== "undefined" && document.fullscreenEnabled === true;
}

export function isFullScreen(): boolean {
  return Boolean(document.fullscreenElement);
}

/** Must run inside the user's click: both calls need its activation. */
export async function enterFullScreen(): Promise<void> {
  await document.documentElement.requestFullscreen();
  const keyboard = keyboardLock();
  if (!keyboard) return;
  const release = () => {
    if (isFullScreen()) return;
    document.removeEventListener("fullscreenchange", release);
    keyboard.unlock();
  };
  document.addEventListener("fullscreenchange", release);
  // Refused (the user said no, or the browser won't): full screen without the lock is still worth having.
  await keyboard.lock().catch(() => undefined);
}

export async function leaveFullScreen(): Promise<void> {
  keyboardLock()?.unlock();
  if (isFullScreen()) await document.exitFullscreen();
}
