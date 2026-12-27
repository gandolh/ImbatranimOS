import { v4 as uuidv4 } from "uuid";
import { loadLayout, openingPlace, useWindowStore } from "../store/windowStore";

/**
 * This page, among the pages that may name one desktop: a duplicated tab, or a laptop that slept while a phone went on
 * with its desktop. It goes with the windows socket and with each write, and the server lets one page write a desktop.
 */
export const PAGE_ID = uuidv4();

/** The size a window's place belongs to; null where the screen gives every window its place, as a phone does. */
export function placesScreen(): string | null {
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  return openingPlace(viewport, { width: 0, height: 0 }) ? null : `${viewport.width}x${viewport.height}`;
}

/** The desktop's windows for the next tab, as this tab last kept them; null when nothing is open. */
export function layoutText(): string | null {
  const windows = loadLayout();
  if (windows.length === 0) return null;
  const { snapSplits, activeWorkspace } = useWindowStore.getState();
  return JSON.stringify({ windows, snapSplits, workspace: activeWorkspace, screen: placesScreen() });
}
