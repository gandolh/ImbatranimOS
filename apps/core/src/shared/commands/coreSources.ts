import { appsSource } from "./appsSource";
import { getEnabledApps } from "../registry/enabledApps";
import { filesSource } from "./filesSource";
import { recentFilesSource } from "./recentFilesSource";
import {
  registerCommandSource,
  unregisterCommandSource,
  COMMAND_SOURCES,
  type CommandSource,
} from "./CommandSourcesRegistry";

for (const source of [appsSource, filesSource, recentFilesSource]) {
  if (!COMMAND_SOURCES.find((s) => s.group === source.group)) registerCommandSource(source);
}

const appSources = new Map<string, CommandSource[]>();

/**
 * Put an installed app's command sources in the palette and Start's search,
 * after every source already there, replacing any it had. Each is searched,
 * and its results activated, only while the app is enabled, so turning the
 * app off takes its results away at once. A source whose group another
 * source already has is left out: a result finds its source by its group.
 * Returns the groups left out.
 */
export function registerAppSources(appId: string, sources: readonly CommandSource[]): string[] {
  unregisterAppSources(appId);
  const enabled = () => getEnabledApps().some((a) => a.id === appId);
  const taken = new Set(COMMAND_SOURCES.map((s) => s.group));
  const added: CommandSource[] = [];
  const refused: string[] = [];
  for (const source of sources) {
    if (taken.has(source.group)) {
      refused.push(source.group);
      continue;
    }
    taken.add(source.group);
    const gated: CommandSource = {
      group: source.group,
      search: (query, ctx) => (enabled() ? source.search(query, ctx) : Promise.resolve([])),
      activate: (item) => {
        if (enabled()) source.activate(item);
      },
    };
    registerCommandSource(gated, appId);
    added.push(gated);
  }
  appSources.set(appId, added);
  return refused;
}

/** Take an app's sources out of the palette and Start: it was uninstalled or rebuilt. */
export function unregisterAppSources(appId: string): void {
  for (const source of appSources.get(appId) ?? []) unregisterCommandSource(source);
  appSources.delete(appId);
}

const APP_LIMIT = 5;
/** The tier of an app whose letters only come in the right order somewhere in its words. */
const LOOSE = 6;

type Result = { id: string; group: string; label?: string; subtitle?: string };

const typed = (query: string) => query.trim().toLowerCase();
const isApp = (item: Result) => item.group === "Apps";

function appTier(q: string, name: string, description: string, meta: string[]): number {
  const n = name.toLowerCase();
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 3;
  if (meta.some((m) => m.toLowerCase().includes(q))) return 4;
  if (description.toLowerCase().includes(q)) return 5;
  return LOOSE;
}

/** The apps among `items`, the best match for `q` on top. Equal ones stay in their order. */
function orderedApps<T extends Result>(items: T[], q: string): { item: T; tier: number }[] {
  const enabled = getEnabledApps();
  return items
    .filter(isApp)
    .map((item) => {
      const app = enabled.find((a) => `app:${a.id}` === item.id);
      return { item, tier: appTier(q, item.label ?? app?.name ?? "", item.subtitle ?? "", app?.meta ?? []) };
    })
    .sort((a, b) => a.tier - b.tier);
}

/** The palette's order: apps first, the best match on top, then the rest as it was found. As found while nothing is typed. */
export function appsFirst<T extends Result>(items: T[], query: string): T[] {
  const q = typed(query);
  if (!q) return items;
  return [...orderedApps(items, q).map(({ item }) => item), ...items.filter((item) => !isApp(item))];
}

/**
 * Start's order: apps first, ranked by match quality and capped so files still show, then every
 * other group in source order. Pure subsequence matches are dropped when a better
 * one exists. Results that point at the same path (a file found by search and by
 * recents) appear once.
 */
export function rankApps<T extends Result>(items: T[], query = "", appLimit = APP_LIMIT): T[] {
  const q = typed(query);
  let apps = items.filter(isApp);
  if (q) {
    const ordered = orderedApps(items, q);
    const hasBetter = ordered.some(({ tier }) => tier < LOOSE);
    apps = ordered.filter(({ tier }) => !hasBetter || tier < LOOSE).map(({ item }) => item);
  }
  const seen = new Set<string>();
  const others = items
    .filter((i) => !isApp(i))
    .filter((i) => {
      if (!i.subtitle) return true;
      if (seen.has(i.subtitle)) return false;
      seen.add(i.subtitle);
      return true;
    });
  return [...apps.slice(0, appLimit), ...others];
}
