import { required } from "../lib/required";
import { lazy, type ComponentType } from "react";
import { create } from "zustand";
import {
  Bomb,
  Bookmark,
  Briefcase,
  Castle,
  Dices,
  DraftingCompass,
  FilePen,
  FileText,
  Gamepad2,
  Ghost,
  GitBranch,
  Joystick,
  ListTodo,
  Map as MapIcon,
  Package,
  PenTool,
  Presentation,
  Puzzle,
  Rocket,
  Ruler,
  Send,
  Sheet,
  Spade,
  Sprout,
  Swords,
  Table,
  Trophy,
} from "lucide-react";
import { api } from "../../lib/axios";
import { pruneKitStyles } from "../../modules/marketplace/kitStyles";
import { preloadKitApp } from "../../modules/marketplace/kitPreload";
import { isLinuxWindow } from "../../modules/linux-windows/kind";
import { APP_REGISTRY } from "../../manifest";
import { whenIdle } from "../lib/whenIdle";
import { useWindowStore } from "../store/windowStore";
import type { AppConfig } from "../../contract";

/**
 * The second registry beside `manifest.ts`: apps installed from
 * the marketplace catalog. `manifest.ts` stays the one place built-in add-ons
 * are composed; these arrive at runtime, from `GET /marketplace`, and are
 * spliced into the same `APP_REGISTRY` array so the launcher, the add-on
 * toggles, intents and the window container treat them like any other app.
 *
 * `APP_REGISTRY` is read imperatively all over the shell, so it is mutated in
 * place and {@link useRegistryVersion} tells the components that render from
 * it to look again.
 */

/**
 * One app as the backend lists it (`MarketplaceApp` there): an app of a
 * catalog descriptor (several to a descriptor since one catalog entry, several apps), or
 * an app installed from a URL.
 */
export type MarketplaceApp = {
  id: string;
  /**
   * The descriptor that installs it, which the routes keyed by
   * `:id` take: install, uninstall, log, lease, server. Equal to `id` for a
   * one-app descriptor and a URL app. Read it with {@link descriptorIdOf}.
   */
  descriptorId: string;
  /** The descriptor's name: a suite's heading in the pane. `name` for a one-app descriptor. */
  descriptorName: string;
  name: string;
  description: string;
  meta: string[];
  type: "static" | "service";
  icon: string;
  window: { defaultSize: { w: number; h: number }; minSize: { w: number; h: number } };
  capabilities: Capability[];
  /** A second launch opens a second window. False for games, which say nothing. */
  multiInstance: boolean;
  /** File types it offers to open, after the built-in apps that claim them. */
  opens: string[];
  /**
   * A kit app whose module exports `Background`, which the desktop mounts with
   * no window. For an installed app, what its live build declared. A backend
   * from before hooks sends none, which reads as false. See {@link declaresHooks}.
   */
  background?: boolean;
  /** A kit app whose module exports `commandSources`, read like `background`. */
  commandSources?: boolean;
  minSystemVersion: number;
  /**
   * A kit app's shared kit version: a component the desktop
   * renders with its own React and UI kit, built against this version of
   * them. Null for an app that exports `mount`, and for a URL app; a backend
   * from before the shared kit sends none, which reads the same. For an installed
   * app, what its live build was made against. Read it with {@link isKitApp}.
   */
  sharedKit?: number | null;
  /**
   * The shared kit the catalog's descriptor names now, whatever
   * the live build was made against. Null for an app that exports `mount`
   * and for a URL app. A backend from before the same-ref rebuild sends none: unknown,
   * so the desktop cannot tell whether a rebuild would help. Read it with
   * {@link rebuildFixesKit}.
   */
  catalogSharedKit?: number | null;
  ref: string;
  /**
   * How the desktop runs it: `native` imports its module into this page (a
   * catalog app, or an app from a URL built from source), the only way left.
   */
  runtime: "native";
  /** Where a URL app came from, as resolved at install. Absent for a catalog app. */
  source?: AppSource;
  /**
   * An app from a URL that builds from source: how it came to be trusted at
   * its installed commit when installed (the OS's verified list, or the
   * owner), and whether the verified list names that commit now. Absent for a
   * catalog app.
   */
  trust?: { by: "verified" | "owner"; at: number; verified?: boolean };
  installed: {
    ref: string;
    buildId: string;
    installedAt: number;
    /** What the desktop imports, relative to the API's base. Absent when the build recorded none for it. */
    entryPath?: string;
    /** A kit app's stylesheets, relative to the API's base like `entryPath`. */
    stylePaths?: string[];
    missing: boolean;
  } | null;
  job: { state: "queued" | "fetching" | "building" | "failed"; reason?: string } | null;
  server: { state: "stopped" } | { state: "starting" | "up"; port: number } | { state: "crashed"; reason: string };
};

export type Capability = "fs" | "http" | "intents" | "notify" | "shortcuts" | "schedule";

/** A URL app's source (contract B's `Inspection['source']`). */
export type AppSource = {
  /** Normalized, e.g. `https://github.com/o/r/tree/main/sub`. */
  url: string;
  /** `https://github.com/o/r`. */
  repo: string;
  /** The branch or tag asked for; null = the default branch. */
  ref: string | null;
  /** The commit installed, 40 hex. */
  commit: string;
  subdir: string | null;
};

/**
 * The descriptor id an app's routes take. A backend from before one catalog entry, several apps
 * sends none, and there every app was its own descriptor.
 */
export function descriptorIdOf(app: Pick<MarketplaceApp, "id" | "descriptorId">): string {
  return app.descriptorId ?? app.id;
}

/**
 * True for a kit app: a catalog app whose module exports a
 * component, rendered in the desktop's tree.
 */
export function isKitApp(app: Pick<MarketplaceApp, "sharedKit">): boolean {
  return typeof app.sharedKit === "number";
}

/**
 * True for a kit app that declares a hook: its module loads after sign-in, with
 * no window open, so its background service runs and its commands are searched
 * (`kitHooks.tsx`). Only a declared hook loads a module before a window opens.
 */
export function declaresHooks(
  app: Pick<MarketplaceApp, "runtime" | "sharedKit" | "background" | "commandSources">,
): boolean {
  return isKitApp(app) && (app.background === true || app.commandSources === true);
}

/**
 * True when building an installed kit app again at the same ref would make it
 * run on a desktop with shared kit `desktopKit`: its live build
 * was made against another kit, and the catalog's descriptor now names this
 * one. False when the catalog names another kit too (a rebuild would make the
 * same mismatch) or says nothing (a backend from before the same-ref rebuild).
 */
export function rebuildFixesKit(
  app: Pick<MarketplaceApp, "runtime" | "sharedKit" | "catalogSharedKit" | "installed">,
  desktopKit: number,
): boolean {
  if (!app.installed || !isKitApp(app) || app.sharedKit === desktopKit) return false;
  return app.catalogSharedKit === desktopKit;
}

/**
 * The build a kit app's stylesheets belong to, `<descriptor id>@<build id>`:
 * every app of one build shares its links in the page. Null when not installed.
 */
export function kitBuildKey(app: Pick<MarketplaceApp, "id" | "descriptorId" | "installed">): string | null {
  return app.installed ? `${descriptorIdOf(app)}@${app.installed.buildId}` : null;
}

export type MarketplaceListing = {
  apps: MarketplaceApp[];
  /**
   * Catalog files that could not be read, and installed apps that cannot run;
   * the latter carry `appId` so the pane can uninstall them. `retired` marks a
   * prebuilt app from a URL, a kind this OS no longer runs, with its name and
   * source as far as its record still reads. `neverInstalled` marks a failed
   * install from a URL whose stored record is damaged, for the pane to clear.
   */
  problems: {
    file: string;
    problem: string;
    appId?: string;
    retired?: { name: string; source: AppSource | null };
    neverInstalled?: true;
  }[];
};

type IconComponent = AppConfig["icon"];

const ICONS: Record<string, IconComponent> = {
  package: Package,
  "gamepad-2": Gamepad2,
  joystick: Joystick,
  puzzle: Puzzle,
  swords: Swords,
  sprout: Sprout,
  castle: Castle,
  rocket: Rocket,
  dices: Dices,
  ghost: Ghost,
  trophy: Trophy,
  map: MapIcon,
  bomb: Bomb,
  spade: Spade,
  "file-text": FileText,
  "file-pen": FilePen,
  table: Table,
  sheet: Sheet,
  presentation: Presentation,
  "pen-tool": PenTool,
  "drafting-compass": DraftingCompass,
  ruler: Ruler,
  briefcase: Briefcase,
  "list-todo": ListTodo,
  bookmark: Bookmark,
  "git-branch": GitBranch,
  send: Send,
};

/** The icon names a descriptor may use, for the descriptor check and the docs. */
export const MARKETPLACE_ICON_NAMES: readonly string[] = Object.keys(ICONS);

/**
 * The icon a descriptor or manifest names, or the package icon. `name` comes
 * from an app's own manifest, so look it up as an own key only: `ICONS[name]`
 * would hand back `Object` for "constructor" (and a function for "toString"),
 * and rendering that as a component crashes the pane.
 */
export function marketplaceIcon(name: string): IconComponent {
  return Object.hasOwn(ICONS, name) ? ICONS[name] : Package;
}

const useRegistryStore = create<{
  version: number;
  ids: string[];
  /** Listed apps left out because a built-in app has their id. */
  clashes: string[];
  /** A listing was read since the page loaded, so an app that isn't in the registry is not just late. */
  read: boolean;
}>(() => ({
  version: 0,
  ids: [],
  clashes: [],
  read: false,
}));

/** False until a listing was read since the page loaded: an app that isn't in the registry may still come. */
export function useAppsKnown(): boolean {
  return useRegistryStore((s) => s.read);
}

/**
 * Of `windows`, the ids of those whose app the listing says is gone: not installed, or not listed at all. A window
 * stays while a problem could be about its app. That of an app from a URL names it; a catalog file that can't be read
 * doesn't say which apps are in it, so any problem keeps the window of any other app.
 */
export function windowsOfGoneApps(
  windows: readonly { id: string; appId: string }[],
  { apps, problems }: MarketplaceListing,
  registered: ReadonlySet<string>,
): string[] {
  const isGone = (appId: string) => {
    if (registered.has(appId) || isLinuxWindow(appId)) return false;
    const app = apps.find((a) => a.id === appId);
    if (app && (app.installed || (app.job && app.job.state !== "failed"))) return false;
    return !problems.some((p) => !appId.startsWith("x-") || p.appId === appId);
  };
  return windows.filter((w) => isGone(w.appId)).map((w) => w.id);
}

/**
 * Tell the components that render from `APP_REGISTRY` that it changed, for
 * entries spliced in outside this file (Start's Linux entries).
 */
export function noteRegistryChanged(): void {
  useRegistryStore.setState((s) => ({ version: s.version + 1 }));
}

/** Subscribe a component to marketplace apps arriving in or leaving `APP_REGISTRY`. */
export function useRegistryVersion(): number {
  return useRegistryStore((s) => s.version);
}

/** True when `appId` is a marketplace app rather than a built-in add-on. */
export function isMarketplaceApp(appId: string): boolean {
  return useRegistryStore.getState().ids.includes(appId);
}

/**
 * The ids of listed apps the registry left out because a built-in app has
 * the same id (the built-in wins, and the pane says so).
 */
export function useBuiltInClashes(): string[] {
  return useRegistryStore((s) => s.clashes);
}

let hookApps: MarketplaceApp[] = [];

/** The apps whose hooks `kitHooks.tsx` loads, as the last sync left them. */
export function kitHookApps(): readonly MarketplaceApp[] {
  return hookApps;
}

const services = new Map<string, { entryPath: string; Service: ComponentType }>();

/** True while the build of `appId` whose entry is `entryPath` is the one the registry holds. */
export function isCurrentBuild(appId: string, entryPath: string): boolean {
  return hookApps.some((a) => a.id === appId && a.installed?.entryPath === entryPath);
}

/**
 * Put a kit app's background service on its registry entry, where
 * `BackgroundServices` mounts it as it mounts a built-in's. `kitHooks.tsx`
 * calls this once the app's module has loaded. Nothing when the app's build
 * has changed since the load started: its own load follows. The next sync
 * that leaves the build out takes the service with it.
 */
export function setKitService(app: MarketplaceApp, Service: ComponentType): void {
  const entryPath = app.installed?.entryPath;
  if (!entryPath || !isCurrentBuild(app.id, entryPath)) return;
  services.set(app.id, { entryPath, Service });
  const config = APP_REGISTRY.find((a) => a.id === app.id);
  if (!config) return;
  config.background = Service;
  noteRegistryChanged();
}

/** The apps the last sync registered, each with the component its windows render. */
let registered = new Map<string, { app: MarketplaceApp; component: AppConfig["component"] }>();

/** Which build of an app a window runs. Another one is another component, and its windows start afresh. */
function buildOf(app: MarketplaceApp): string {
  return [app.id, app.runtime ?? "native", app.installed?.buildId, app.installed?.entryPath, app.source?.commit].join(
    "@",
  );
}

function componentOf(app: MarketplaceApp): AppConfig["component"] {
  return lazy(async () => {
    if (isKitApp(app)) {
      preloadKitApp(app, kitBuildKey(app));
      const [{ KitAppHost }, { startKitApp }] = await Promise.all([
        import("../../modules/marketplace/KitAppHost"),
        import("../../modules/marketplace/kitModule"),
      ]);
      startKitApp(app);
      const Host: ComponentType<{ windowId: string }> = ({ windowId }) => <KitAppHost windowId={windowId} app={app} />;
      return { default: Host };
    }
    const { NativeAppHost } = await import("../../modules/marketplace/NativeAppHost");
    const Host: ComponentType<{ windowId: string }> = ({ windowId }) => <NativeAppHost windowId={windowId} app={app} />;
    return { default: Host };
  });
}

function toAppConfig(app: MarketplaceApp, component: AppConfig["component"]): AppConfig {
  const service = services.get(app.id);
  return {
    id: app.id,
    name: app.name,
    description: app.description,
    meta: [...app.meta, "marketplace"],
    icon: marketplaceIcon(app.icon),
    component,
    multiInstance: app.multiInstance === true,
    ...(app.opens?.length ? { opens: [...app.opens] } : {}),
    ...(service && service.entryPath === app.installed?.entryPath ? { background: service.Service } : {}),
    defaultSize: { width: app.window.defaultSize.w, height: app.window.defaultSize.h },
    minSize: { width: app.window.minSize.w, height: app.window.minSize.h },
    ...(isKitApp(app) ? { fillsDesktop: true } : {}),
  };
}

function isRunnable(app: MarketplaceApp): boolean {
  if (!app.installed || app.installed.missing) return false;
  return typeof app.installed.entryPath === "string";
}

/** The apps of a listing that belong in the registry: an id once, and none that a built-in app has. */
function registrable(apps: MarketplaceApp[]): MarketplaceApp[] {
  const taken = builtInIds();
  return apps.filter((app) => {
    if (!isRunnable(app) || taken.has(app.id)) return false;
    taken.add(app.id);
    return true;
  });
}

/**
 * Put the installed, runnable apps of a listing into `APP_REGISTRY`, replacing
 * whatever the previous listing put there. A built-in id always wins: a
 * marketplace app cannot shadow Settings or the Terminal. The windows of an app
 * whose build is the same stay as they are.
 */
export function syncMarketplaceApps(apps: MarketplaceApp[]): void {
  const builtIn = builtInIds();
  const next = registrable(apps);
  for (let i = APP_REGISTRY.length - 1; i >= 0; i--) {
    if (!builtIn.has(APP_REGISTRY[i].id)) APP_REGISTRY.splice(i, 1);
  }
  const before = registered;
  registered = new Map();
  const kitBuilds = new Set<string>();
  const hooked: MarketplaceApp[] = [];
  for (const app of next) {
    const old = before.get(app.id);
    const component = old && buildOf(old.app) === buildOf(app) ? old.component : componentOf(app);
    registered.set(app.id, { app, component });
    APP_REGISTRY.push(toAppConfig(app, component));
    if (isKitApp(app)) kitBuilds.add(required(kitBuildKey(app), "the kit build key"));
    if (declaresHooks(app)) hooked.push(app);
  }
  pruneKitStyles(kitBuilds);
  hookApps = hooked;
  for (const [id, { entryPath }] of services) {
    if (!isCurrentBuild(id, entryPath)) services.delete(id);
  }
  useRegistryStore.setState((s) => ({
    version: s.version + 1,
    ids: [...registered.keys()],
    clashes: clashesWith(apps, builtIn),
  }));
  syncKitHooks();
}

let kitHooksChunk: Promise<typeof import("../../modules/marketplace/kitHooks")> | null = null;

function syncKitHooks(): void {
  if (hookApps.length === 0 && !kitHooksChunk) return;
  whenIdle(() => {
    kitHooksChunk ??= import("../../modules/marketplace/kitHooks");
    kitHooksChunk.then(
      (m) => m.syncKitHooks(),
      () => {
        kitHooksChunk = null;
      },
    );
  });
}

function clashesWith(apps: MarketplaceApp[], builtIn: ReadonlySet<string>): string[] {
  return [...new Set(apps.map((a) => a.id).filter((id) => builtIn.has(id)))];
}

function builtInIds(): Set<string> {
  const ours = new Set(useRegistryStore.getState().ids);
  return new Set(APP_REGISTRY.map((a) => a.id).filter((id) => !ours.has(id)));
}

let asked = 0;
/** The newest listing that was read, by when it was asked for. */
let latest: { turn: number; listing: MarketplaceListing } | null = null;
type ListingWatcher = (listing: MarketplaceListing, known: ReadonlySet<string>) => void;

const watchers = new Set<ListingWatcher>();

/**
 * Hands `watch` the newest listing now, when there is one, and every later one before the registry follows it. `known`
 * are the ids the registry has by the listing alone, with the desktop's own apps.
 */
export function watchListings(watch: ListingWatcher): void {
  watchers.add(watch);
  if (latest) watch(latest.listing, knownBy(latest.listing));
}

function knownBy({ apps }: MarketplaceListing): ReadonlySet<string> {
  return new Set([...builtInIds(), ...apps.filter(isRunnable).map((a) => a.id)]);
}

/**
 * The apps a window still needs, as the registry has them: any that the listing no longer has, so that its window can
 * ask about unsaved work and be used after a Cancel, and one that has a new build while a window holds unsaved work,
 * which the new build would start without.
 */
function appsInUse({ apps }: MarketplaceListing): MarketplaceApp[] {
  const { windows } = useWindowStore.getState();
  return [...registered.values()]
    .map(({ app }) => app)
    .filter((app) => {
      const next = apps.find((a) => a.id === app.id && isRunnable(a));
      if (next && buildOf(next) === buildOf(app)) return false;
      return windows.some((w) => w.appId === app.id && (!next || w.unsaved));
    });
}

/** Bring the registry in line with the newest listing, as far as the open windows allow. */
function syncWithListing(): void {
  if (!latest) return;
  const { listing } = latest;
  const inUse = appsInUse(listing);
  const apps = [...listing.apps.filter((a) => !inUse.some((b) => b.id === a.id)), ...inUse];
  const builds = [...registered.values()].map(({ app }) => buildOf(app));
  if (registrable(apps).map(buildOf).join() !== builds.join()) {
    syncMarketplaceApps(apps);
    return;
  }
  const clashes = clashesWith(apps, builtInIds());
  if (clashes.join() !== useRegistryStore.getState().clashes.join()) useRegistryStore.setState({ clashes });
}

useWindowStore.subscribe((now, before) => {
  if (now.windows.length < before.windows.length) syncWithListing();
});

/**
 * Fetch the catalog and sync the registry. Resolves the listing for the pane. Requests can be answered out of order, so
 * one that a newer one has overtaken changes nothing and resolves that one's listing.
 */
export async function loadMarketplace(): Promise<MarketplaceListing> {
  const turn = ++asked;
  const { data } = await api.get<MarketplaceListing>("/marketplace");
  if (latest && latest.turn > turn) return latest.listing;
  latest = { turn, listing: data };
  for (const watch of watchers) watch(data, knownBy(data));
  syncWithListing();
  if (!useRegistryStore.getState().read) useRegistryStore.setState({ read: true });
  return data;
}
