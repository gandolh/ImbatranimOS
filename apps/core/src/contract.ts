import type { ComponentType, LazyExoticComponent } from "react";
import type { CommandSource } from "./shared/commands/CommandSourcesRegistry";

/**
 * A desktop widget an app contributes: a small always-visible
 * panel the user can place on the desktop — Win7 gadgets, in the house style.
 *
 * Unlike `desktopLayer` (one free-form surface the app paints itself), a
 * widget is *hosted*: core owns placement, drag, clamping and persistence, so
 * every widget behaves identically and none reimplements the choreography.
 * Contract for the component: render exactly the widget's content (the host
 * draws the frame), be cheap, poll in seconds not frames, and hold no
 * WebSocket.
 */
export type WidgetConfig = {
  /** Unique within the app; the stored key is `<appId>:<id>`. */
  id: string;
  /** Shown in the desktop's "Add widget" menu. */
  name: string;
  component: ComponentType | LazyExoticComponent<ComponentType>;
  /** Fixed size in px — widgets are not resizable (v1). */
  defaultSize: { width: number; height: number };
};

/**
 * The add-on contract. An add-on package (`apps/add-ons/<app>`) exports a
 * single `manifest: AddonManifest` from its entry point; core's
 * `manifest.ts` — the ONE file allowed to import add-on packages —
 * aggregates them into APP_REGISTRY and registers their command sources.
 */
export type AppConfig = {
  id: string;
  name: string;
  description: string;
  meta: string[];
  /**
   * A built-in app's icon comes from the kit's icon pack and names its tile colour in `tile` (a `--k-icon-*` token),
   * which the desktop's tile takes. A lucide glyph has none.
   */
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }> & { tile?: string };
  component: ComponentType<{ windowId: string }> | LazyExoticComponent<ComponentType<{ windowId: string }>>;
  multiInstance: boolean;
  defaultSize: { width: number; height: number };
  minSize: { width: number; height: number };
  /**
   * Below 1280 px the window opens filling the desktop less 8 px around,
   * instead of at `defaultSize` (2026-11-13). The catalog's kit apps (Docs,
   * Sheets, Slides, PDF and the rest of imbatranim-apps) have it; on a phone
   * every window opens maximized whatever this says.
   */
  fillsDesktop?: boolean;
  /**
   * Lowercase file extensions this app can open — the `.desktop` `MimeType=`
   * analogue.
   *
   * Declarative data, deliberately: core computes the extension → candidates
   * table from `APP_REGISTRY`, so an app announces what it handles **in its own
   * manifest** instead of the file manager keeping a list of everyone else's
   * types. That list was the coupling `manifest.ts` exists to avoid, and it is
   * why the PDF split's PDF mismatch happened — the weaker app owned `.pdf` because
   * the map said so and nobody looked.
   *
   * Order matters: when several apps claim an extension and the user has not
   * chosen, the **first in registry order** wins. Extensionless names
   * (`Dockerfile`, `Makefile`) are matched too — see `extensionOf`.
   */
  opens?: string[];
  /**
   * The app reads the folder of a file the OS opens with it: a file opened
   * from Files, Open With or a launcher, or picked in the OS's Open or Save
   * dialog, comes with read on its folder (listing it, reading the files
   * directly in it) for that window. For an app that works on a file's
   * neighbours: a player's queue, a viewer's next image, a document's
   * relative images. Without it, the app gets the file alone. An open the
   * app makes itself never brings the folder. After a reload, and in the next
   * tab, the desktop gives the window the same folder again.
   */
  readsOpenedFolder?: boolean;
  /**
   * The app adds files under an `assets/` folder beside a file the OS opens
   * with it (an open from Files, Open With or a launcher, or a pick in the
   * OS's Open or Save dialog): that window may make the folder, list it, read
   * the files directly in it and make new files there. Never write over,
   * rename or remove one: a name already taken is refused, and the app picks
   * another. For a document's attachments, such as Notepad's pasted images.
   * An open the app makes itself never brings it.
   */
  attachesUnderAssets?: boolean;
  /**
   * Optional component painted on the **desktop**, beneath every window.
   *
   * The seam exists so Sticky Notes can put notes on the desktop
   * without core importing that package — core knows only "some app contributed a
   * layer", exactly as it knows only "some app contributed a command source".
   *
   * Contract for anything rendering here:
   *
   * - It is mounted once, always, whether or not the app's window is open — that
   *   is the point, and it means the component must be cheap when it has nothing
   *   to draw.
   * - Its wrapper is `pointer-events-none`, so the layer never swallows a click
   *   meant for the wallpaper or an icon. Anything interactive inside it must opt
   *   back in with `pointer-events-auto` on its own element.
   * - It sits **above** the icon grid, because the icon container spans the whole
   *   desktop and would otherwise intercept every click aimed at the layer. Draw
   *   only where the user has actually put something.
   * - A layer that throws is hidden until the desktop mounts again, and one
   *   notification says "<name> stopped working on the desktop." The rest of
   *   the desktop stays.
   */
  desktopLayer?: ComponentType | LazyExoticComponent<ComponentType>;
  /**
   * Optional headless **desktop-lifetime service**: mounted by the
   * shell from login to tab close, whether or not any of the app's windows are
   * open, and unmounted when the add-on is disabled.
   *
   * The seam exists so Clock alarms and Calendar reminders can fire without
   * their windows being open (Todo's due dates too, now an installed app's
   * `Background`) — the apps used to apologise for exactly this. Contract for anything mounted here:
   *
   * - It renders nothing (`return null`); it exists for effects.
   * - It must be cheap: one slow interval, no per-frame work, no WebSockets.
   * - Anything user-visible it produces goes through `notify(...)`, and any
   *   occurrence-shaped notification must be claimed first (see
   *   `claimScheduleOccurrence`) so a second desktop tab does not double-toast.
   */
  background?: ComponentType;
  /** Desktop widgets this app contributes — hosted by core's layer. */
  widgets?: WidgetConfig[];
};

export type AddonManifest = AppConfig & {
  /** Optional command-palette sources this app contributes. */
  commandSources?: CommandSource[];
};
