import { readPref, writePref } from "../../lib/prefs";
import { useAssociationStore } from "../registry/associations";
import { useAddonStore } from "./addonStore";
import { launcherFileName, useDesktopStore } from "./desktopStore";
import { useStartPinsStore } from "./startPinsStore";
import { useStartupStore } from "./startupStore";

/**
 * Built-in apps that left, and the one-time move of the owner's choices to the
 * app that replaced them: a suite app when the built-in left for
 * imbatranim-office (decisions-office-suite.md), or another built-in when two
 * did one job (Markdown Editor into Notepad, Archive Manager into Files).
 *
 * Each retirement run adds its pair here: the retired id, then the app that
 * replaces it. Two retired apps may map to one (PDF Viewer and norPDF both
 * became Office's PDF).
 */
export const RETIRED_APP_IDS: readonly (readonly [from: string, to: string])[] = [
  ["docs", "office-docs"],
  ["slides", "office-slides"],
  ["sheets", "office-sheets"],
  ["norpdf", "office-pdf"],
  ["pdf-viewer", "office-pdf"],
  ["markdown-editor", "notepad"],
  ["archive-manager", "file-manager"],
];

const BUILT_IN_TARGETS: ReadonlySet<string> = new Set(["notepad", "file-manager"]);

/** The dotfile that records which pairs have been moved. */
export const APP_ID_MIGRATIONS_KEY = "imbatranimos:app-id-migrations";

const RENAMED = new Map(RETIRED_APP_IDS);

/**
 * The id an app goes by now: the suite's for a retired built-in, else `id`.
 * For app ids kept outside the dotfiles, such as the server's recents, which
 * are read through this rather than rewritten.
 */
export function currentAppId(id: string): string {
  return RENAMED.get(id) ?? id;
}

function pairTag(from: string, to: string): string {
  return `${from}>${to}`;
}

function readDone(): string[] {
  try {
    const parsed = JSON.parse(readPref(APP_ID_MIGRATIONS_KEY) ?? "{}") as { done?: unknown };
    return Array.isArray(parsed.done) ? parsed.done.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}

function swapIn(list: readonly string[], from: string, to: string): string[] | null {
  if (!list.includes(from)) return null;
  const next: string[] = [];
  for (const id of list) {
    const now = id === from ? to : id;
    if (!next.includes(now)) next.push(now);
  }
  return next;
}

function swapKeepingTarget(list: readonly string[], from: string, to: string): string[] | null {
  if (!list.includes(from)) return null;
  if (list.includes(to)) return list.filter((id) => id !== from);
  return list.map((id) => (id === from ? to : id));
}

function moveChoices(from: string, to: string): void {
  const { overrides } = useAssociationStore.getState();
  if (Object.values(overrides).includes(from)) {
    useAssociationStore.setState({
      overrides: Object.fromEntries(Object.entries(overrides).map(([ext, id]) => [ext, id === from ? to : id])),
    });
  }

  const { iconPositions } = useDesktopStore.getState();
  const fromKey = launcherFileName(from);
  const toKey = launcherFileName(to);
  const old = iconPositions[fromKey];
  if (old) {
    const { [fromKey]: _gone, ...rest } = iconPositions;
    const keep = iconPositions[toKey]?.pinned ? iconPositions[toKey] : old;
    useDesktopStore.setState({ iconPositions: { ...rest, [toKey]: keep } });
  }

  const apps = swapIn(useStartupStore.getState().apps, from, to);
  if (apps) useStartupStore.setState({ apps });

  const pins = swapKeepingTarget(useStartPinsStore.getState().pins, from, to);
  if (pins) useStartPinsStore.setState({ pins });
}

function moveDisabled(froms: readonly string[], to: string): void {
  let disabled: readonly string[] = useAddonStore.getState().disabled;
  if (BUILT_IN_TARGETS.has(to)) {
    if (froms.some((id) => disabled.includes(id))) {
      useAddonStore.setState({ disabled: disabled.filter((id) => !froms.includes(id)) });
    }
    return;
  }
  if (!froms.every((id) => disabled.includes(id))) return;
  for (const from of froms) disabled = swapIn(disabled, from, to) ?? disabled;
  useAddonStore.setState({ disabled: [...disabled] });
}

/**
 * Move the owner's choices from each retired built-in to its suite app, once
 * per pair. Runs at sign-in, after the dotfiles are rehydrated from the server
 * (`rehydrateDotfileStores`), so it rewrites the server's copy, and the record
 * of what ran is a dotfile too: a second browser does nothing again.
 *
 * Whether the suite is installed does not matter. A choice for an app that is
 * not installed stays where it was put: `resolveOpener` skips an override
 * whose app is missing, the desktop shows no icon for it and startup skips it,
 * and all of them come back the moment Office is installed.
 */
export function migrateRetiredAppIds(): void {
  const done = readDone();
  const pending = RETIRED_APP_IDS.filter(([from, to]) => !done.includes(pairTag(from, to)));
  if (pending.length === 0) return;

  const sources = new Map<string, string[]>();
  for (const [from, to] of pending) {
    moveChoices(from, to);
    sources.set(to, [...(sources.get(to) ?? []), from]);
  }
  for (const [to, froms] of sources) moveDisabled(froms, to);

  done.push(...pending.map(([from, to]) => pairTag(from, to)));
  writePref(APP_ID_MIGRATIONS_KEY, JSON.stringify({ done }));
}
