import { useEffect, useMemo, useRef, useState } from "react";
import { ContextMenu, useLongPress } from "@imbatranim/ui";
import { m, useReducedMotion } from "framer-motion";
import { History, Search, Trash2 } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { useEnabledApps } from "../../registry/enabledApps";
import type { AppConfig } from "../../../contract";
import { activateItem, appOfItem, searchAllSources, type CommandItem } from "../../commands/CommandSourcesRegistry";
import { rankApps } from "../../commands/coreSources";
import { decodeId as decodeFile } from "../../commands/filesSource";
import { decodeId as decodeRecentFile } from "../../commands/recentFilesSource";
import { useStartPinsStore } from "../../store/startPinsStore";
import { Logo } from "../brand/Logo";
import { sessionAction } from "../power/sessionActions";
import { motionReady } from "../../../lib/motionReady";
import { clearRecentFiles, useRecentFilesQuery, type RecentFile } from "../../../lib/recentFiles";
import { openApp } from "../../intents/openApp";
import { launchLinuxApp, linuxLauncherActions } from "../../../modules/linux-windows/launchers";
import { addToDesktop, useHasLauncher } from "../desktop/desktopFolder";
import { entryGlyph } from "../desktop/entryGlyph";
import { notify } from "../../store/notificationStore";
import { GLYPH_TILE, PACK_TILE, isPackIcon } from "../../lib/packIcon";
import { ROW_TILE, RowTile } from "../RowTile";

const NAV = "[data-start-nav]";

function entryOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-start-entry]") : null;
}

function isTouchDevice(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

function letterOf(name: string): string {
  const c = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
}

const entryClass = cn(
  "group rounded-item text-left outline-none",
  "hover:bg-surface-container-high",
  "focus-visible:ring-on-surface apricot:focus-visible:ring-primary focus-visible:bg-surface-container-high focus-visible:ring-2 focus-visible:ring-inset",
);

/** The file or folder a search result stands for, or null for an app or a command. */
function fileOf(item: CommandItem, recent: readonly RecentFile[]): { kind: "folder" | "file"; path: string } | null {
  if (item.group === "Files") {
    const { type, path } = decodeFile(item.id);
    return { kind: type === "directory" ? "folder" : "file", path };
  }
  if (item.group === "Recent files") {
    const { root, path } = decodeRecentFile(item.id);
    return { kind: recent.find((f) => f.root === root && f.path === path)?.kind ?? "file", path };
  }
  return null;
}

/**
 * The tile of a search result. A file or folder has the icon the desktop gives it, an app its own and a command that of
 * the app it acts in. Anything else keeps a magnifier on the tile.
 */
function ResultTile({ item, apps, recent }: { item: CommandItem; apps: AppConfig[]; recent: readonly RecentFile[] }) {
  const file = fileOf(item, recent);
  if (file) return <RowTile icon={entryGlyph(file.kind, file.path, 28)} className={GLYPH_TILE} />;
  const appId = item.group === "Apps" ? item.id.replace(/^app:/, "") : appOfItem(item);
  return <RowTile icon={apps.find((a) => a.id === appId)?.icon ?? Search} />;
}

const GROUP_LABEL = "text-on-surface-variant text-label font-semibold";

const ACT = cn(
  "rounded-control bg-surface-container-lowest border-outline text-on-surface text-control flex h-[34px] shrink-0 items-center gap-2 border px-[12px] font-semibold whitespace-nowrap outline-none",
  "hover:bg-surface-container-high focus-visible:ring-primary focus-visible:ring-2",
  "touch:h-[48px]",
  "phone:h-[48px] phone:text-subhead",
);

type StartMenuProps = {
  onClose: () => void;
  onOpenApp: (appId: string) => void;
  anchorRef: React.RefObject<HTMLElement | null>;
};

export function StartMenu({ onClose, onOpenApp, anchorRef }: StartMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion() === true;
  // Settled as it opens: without the animation code Start shows at once, and doesn't fade when that comes.
  const [fades] = useState(motionReady);
  const enabledApps = useEnabledApps();
  const pins = useStartPinsStore((s) => s.pins);
  const pinApp = useStartPinsStore((s) => s.pin);
  const unpinApp = useStartPinsStore((s) => s.unpin);
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ for: string; items: CommandItem[] }>({
    for: "",
    items: [],
  });
  const searching = query.trim() !== "";
  const pinned = useMemo(
    () => pins.map((id) => enabledApps.find((a) => a.id === id)).filter((a): a is AppConfig => a !== undefined),
    [pins, enabledApps],
  );
  const atoz = useMemo(() => {
    const sorted = [...enabledApps].sort((a, b) => a.name.localeCompare(b.name));
    const groups: { letter: string; apps: AppConfig[] }[] = [];
    for (const app of sorted) {
      const letter = letterOf(app.name);
      const last = groups[groups.length - 1];
      if (last?.letter === letter) last.apps.push(app);
      else groups.push({ letter, apps: [app] });
    }
    return [...groups.filter((g) => g.letter !== "#"), ...groups.filter((g) => g.letter === "#")];
  }, [enabledApps]);
  const { data: recentFiles } = useRecentFilesQuery();
  const recent = (recentFiles ?? []).slice(0, 6);
  const [entryMenu, setEntryMenu] = useState<{ appId: string; x: number; y: number } | null>(null);
  const entryOnDesktop = useHasLauncher(entryMenu?.appId ?? null);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (entryMenu) return;
      const t = e.target as Node;
      if (menuRef.current?.contains(t)) return;
      if (anchorRef.current?.contains(t)) return;
      onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !entryMenu) onClose();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, anchorRef, entryMenu]);

  useEffect(() => {
    const trigger = anchorRef.current;
    if (isTouchDevice()) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    else searchRef.current?.focus();
    return () => trigger?.focus();
  }, [anchorRef]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let stale = false;
    const t = setTimeout(() => {
      void searchAllSources(q).then((items) => {
        if (!stale) setResults({ for: query, items: rankApps(items, q).slice(0, 12) });
      });
    }, 80);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query]);

  function openResult(item: CommandItem) {
    if (item.group === "Apps") onOpenApp(item.id.replace(/^app:/, ""));
    else activateItem(item);
    onClose();
  }

  async function openTopResult() {
    const q = query.trim();
    if (!q) return;
    const items = results.for === query ? results.items : rankApps(await searchAllSources(q), q).slice(0, 12);
    if (items[0]) openResult(items[0]);
  }

  function handleMenuKeyDown(e: React.KeyboardEvent) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(NAV) ?? []);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const inSearch = document.activeElement === searchRef.current;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[current < 0 ? 0 : (current + 1) % items.length].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length].focus();
    } else if (e.key === "Home" && !inSearch) {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === "End" && !inSearch) {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  }

  const entryPress = useLongPress<HTMLDivElement>(
    (at) => {
      const appId = entryOf(at.target)?.dataset.startEntry;
      if (appId) setEntryMenu({ appId, x: at.clientX, y: at.clientY });
    },
    { ignore: (t) => entryOf(t) === null },
  );

  function handleAddToDesktop(appId: string) {
    const app = enabledApps.find((a) => a.id === appId);
    if (!app) return;
    void addToDesktop(app).catch(() => notify({ title: `Could not add ${app.name} to the desktop`, level: "error" }));
  }

  const cover = sessionAction("cover");
  const logOff = sessionAction("log-off");

  function handleLock() {
    cover.run();
    onClose();
  }

  function handleLogout() {
    onClose();
    logOff.run();
  }

  const recentRows = recent.flatMap((f) => {
    const app = enabledApps.find((a) => a.id === f.appId);
    if (!app) return [];
    const Icon = app.icon;
    return [
      <button
        key={`${f.root}:${f.path}`}
        role="menuitem"
        data-start-nav
        data-start-recent=""
        onClick={() => {
          openApp(f.appId, { openPath: f.path, root: f.root });
          onClose();
        }}
        className={cn(
          entryClass,
          "border-outline-variant flex w-full flex-[1_0_48px] items-center gap-2 rounded-none border-b px-[8px] last:border-b-0",
          "phone:min-h-[44px] phone:flex-none phone:px-[4px]",
        )}
      >
        <span className={ROW_TILE}>
          <Icon size={16} strokeWidth={1.75} />
        </span>
        <span className="phone:flex-row phone:flex-wrap phone:items-baseline phone:justify-between phone:gap-x-3 flex min-w-0 flex-1 flex-col">
          <span className="text-on-surface text-control phone:text-subhead font-semibold break-words">
            {f.path.split("/").pop() ?? f.path}
          </span>
          <span className="text-on-surface-variant text-label phone:text-right break-all">{f.path}</span>
        </span>
      </button>,
    ];
  });

  return (
    <m.div
      ref={menuRef}
      initial={still || !fades ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: still ? 0 : 0.12, ease: "easeOut" }}
      role="menu"
      aria-label="Start menu"
      onKeyDown={handleMenuKeyDown}
      className={cn(
        "z-start apricot:bottom-[52px] apricot:left-2 touch:bottom-[56px] touch:apricot:bottom-[64px] touch:h-[min(740px,calc(100svh-80px))] fixed bottom-[44px] left-0 flex h-[min(740px,calc(100svh-60px))] w-[704px] max-w-[calc(100vw-16px)] flex-col",
        "rounded-menu border-outline-variant bg-surface-container-low overflow-hidden border shadow-(--k-shadow-menu)",
        "phone:inset-x-0 phone:top-[10px] phone:bottom-[56px] phone:h-auto phone:w-auto phone:max-w-none",
        "phone:apricot:inset-x-0 phone:apricot:bottom-[56px]",
        "phone:rounded-t-[18px] phone:rounded-b-none phone:border-x-0 phone:border-b-0",
      )}
    >
      <div className="border-outline-variant bg-surface-container-low phone:px-[12px] shrink-0 border-b px-[16px] py-[8px]">
        <label className="text-on-surface-variant touch:h-[48px] phone:h-[48px] relative block h-[40px]">
          <Search
            size={18}
            strokeWidth={1.75}
            className="phone:left-[14px] pointer-events-none absolute top-1/2 left-[12px] -translate-y-1/2"
          />
          <input
            ref={searchRef}
            data-start-nav
            type="search"
            role="searchbox"
            aria-label="Search apps and files"
            placeholder="Search apps and files"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void openTopResult();
              }
            }}
            className={cn(
              "rounded-control border-outline bg-surface-container-lowest text-on-surface text-body placeholder:text-on-surface-variant block h-full w-full border pr-[12px] pl-[40px] outline-none",
              "focus:ring-primary focus:border-primary focus:ring-2",
              "pointer-coarse:text-index phone:pl-[44px]",
            )}
          />
        </label>
      </div>

      {searching ? (
        <div role="group" aria-label="Search results" className="min-h-0 flex-1 overflow-y-auto px-[8px] py-[8px]">
          {results.for !== query ? null : results.items.length === 0 ? (
            <div className="flex flex-col items-start gap-1 px-[16px] py-[28px]">
              <b className="text-on-surface text-body font-semibold">Nothing found</b>
            </div>
          ) : (
            results.items.map((item) => (
              <button
                key={item.id}
                role="menuitem"
                data-start-nav
                data-start-result={item.id}
                onClick={() => openResult(item)}
                className={cn(entryClass, "flex w-full items-start gap-2 p-[8px]")}
              >
                <ResultTile item={item} apps={enabledApps} recent={recentFiles ?? []} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-on-surface text-control font-semibold">{item.label}</span>
                  <span className="text-on-surface-variant text-label break-words">{item.subtitle ?? item.group}</span>
                </span>
              </button>
            ))
          )}
        </div>
      ) : (
        <div
          className="phone:flex phone:flex-col phone:overflow-y-auto grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]"
          {...entryPress}
        >
          <div className="bg-surface-container-low phone:flex-none phone:overflow-visible phone:px-[16px] phone:pt-[12px] phone:pb-[8px] col-start-2 row-start-1 flex min-h-0 flex-col overflow-y-auto px-[20px] py-[16px]">
            {pinned.length > 0 && (
              <div role="group" aria-label="Pinned">
                <h2 className={GROUP_LABEL}>Pinned</h2>
                <div className="phone:mt-[4px] phone:mb-[8px] phone:gap-y-[2px] mt-[12px] mb-[20px] grid grid-cols-3 gap-x-1 gap-y-2">
                  {pinned.map((app) => {
                    const Icon = app.icon;
                    return (
                      <button
                        key={app.id}
                        role="menuitem"
                        data-start-nav
                        data-start-entry={app.id}
                        data-start-pinned=""
                        onClick={() => {
                          onOpenApp(app.id);
                          onClose();
                        }}
                        className={cn(
                          entryClass,
                          "[-webkit-touch-callout:none]",
                          "rounded-control phone:gap-1 flex flex-col items-center gap-2 px-1 py-[4px] text-center",
                        )}
                      >
                        {isPackIcon(Icon) ? (
                          <span className={PACK_TILE}>
                            <Icon size={52} className="phone:size-[48px] block" />
                          </span>
                        ) : (
                          <span className="rounded-tile bg-surface-bright text-on-surface apricot:text-primary phone:h-[48px] phone:w-[48px] flex h-[52px] w-[52px] items-center justify-center shadow-(--k-shadow-tile)">
                            <Icon size={22} strokeWidth={1.75} />
                          </span>
                        )}
                        <span className="text-on-surface text-control pointer-coarse:text-label w-full break-words">
                          {app.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {recentRows.length > 0 && (
              <div role="group" aria-label="Recent" className="phone:flex-none flex flex-[1_0_auto] flex-col">
                <div className="phone:min-h-[36px] mb-[4px] flex min-h-[32px] items-center justify-between">
                  <span className={cn(GROUP_LABEL, "flex items-center gap-2")}>
                    <History size={14} strokeWidth={1.75} />
                    Recent
                  </span>
                  <button
                    type="button"
                    aria-label="Clear recent files"
                    title="Clear recent files"
                    onClick={() => void clearRecentFiles()}
                    className="rounded-control text-on-surface-variant hover:bg-surface-container-high focus-visible:ring-primary touch:h-[44px] touch:w-[44px] phone:h-[48px] phone:w-[48px] -mr-[8px] flex h-[32px] w-[32px] items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset"
                  >
                    <Trash2 size={16} strokeWidth={1.75} />
                  </button>
                </div>
                <div className="border-outline-variant phone:flex-none flex flex-[1_0_auto] flex-col border-t">
                  {recentRows}
                </div>
              </div>
            )}
          </div>

          <div className="border-outline-variant bg-surface-container phone:flex-none phone:border-t phone:border-r-0 relative col-start-1 row-start-1 flex min-h-0 border-r">
            <div
              className={cn(
                "min-w-0 flex-1 overflow-y-auto pb-[4px]",
                "[mask-image:linear-gradient(to_bottom,black_calc(100%-30px),transparent)]",
                "phone:overflow-visible phone:[mask-image:none] phone:pb-[12px]",
              )}
            >
              {atoz.map(({ letter, apps }) => (
                <section key={letter} role="group" aria-label={letter}>
                  <h3
                    aria-hidden
                    className="font-display text-index text-on-surface-variant apricot:text-primary bg-surface-container phone:pt-[8px] sticky top-0 pt-[4px] pr-[16px] pl-[24px] font-bold"
                  >
                    {letter}
                  </h3>
                  {apps.map((app) => {
                    const Icon = app.icon;
                    return (
                      <button
                        key={app.id}
                        role="menuitem"
                        data-start-nav
                        data-start-entry={app.id}
                        data-start-list=""
                        onClick={() => {
                          onOpenApp(app.id);
                          onClose();
                        }}
                        className={cn(
                          entryClass,
                          "[-webkit-touch-callout:none]",
                          "phone:min-h-[48px] mx-[8px] flex w-[calc(100%-16px)] items-start gap-2 p-[8px]",
                        )}
                      >
                        <RowTile icon={Icon} className="mt-px" />
                        <span className="flex min-w-0 flex-col">
                          <span className="text-on-surface text-control phone:text-subhead font-semibold">
                            {app.name}
                          </span>
                          <span className="text-on-surface-variant text-label break-words">{app.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="border-outline-variant bg-surface-container phone:h-auto phone:px-[12px] phone:pt-[8px] phone:pb-[12px] flex h-[52px] shrink-0 items-center gap-2 border-t px-[16px]">
        <div role="group" aria-label="ImbatranimOS, signed in" className="flex min-w-0 flex-1 items-center gap-2">
          <span className="rounded-tile border-outline-variant bg-surface-container-lowest flex h-[32px] w-[32px] shrink-0 items-center justify-center border">
            <Logo size={18} className="text-on-surface" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="font-display text-on-surface text-lead phone:hidden font-bold">
              Imbatranim<span className="text-primary">OS</span>
            </span>
            <span className="text-on-surface-variant text-label">Signed in</span>
          </span>
        </div>
        <button role="menuitem" data-start-nav onClick={handleLock} className={ACT}>
          <cover.icon size={16} strokeWidth={1.75} className="text-on-surface-variant" />
          {cover.label}
        </button>
        <button
          role="menuitem"
          data-start-nav
          onClick={handleLogout}
          className={cn(ACT, "group/off hover:bg-error-container hover:text-on-error-container hover:border-error")}
        >
          <logOff.icon
            size={16}
            strokeWidth={1.75}
            className="text-on-surface-variant group-hover/off:text-on-error-container"
          />
          {logOff.label}
        </button>
      </div>
      {entryMenu && (
        <ContextMenu
          x={entryMenu.x}
          y={entryMenu.y}
          label={`Actions for ${enabledApps.find((a) => a.id === entryMenu.appId)?.name ?? "app"}`}
          onClose={() => setEntryMenu(null)}
          items={[
            {
              label: "Open",
              onSelect: () => {
                onOpenApp(entryMenu.appId);
                onClose();
              },
            },
            pins.includes(entryMenu.appId)
              ? { label: "Unpin", onSelect: () => unpinApp(entryMenu.appId) }
              : { label: "Pin to Start", onSelect: () => pinApp(entryMenu.appId) },
            {
              label: "Add to desktop",
              disabled: entryOnDesktop,
              onSelect: () => handleAddToDesktop(entryMenu.appId),
            },
            ...(linuxLauncherActions(entryMenu.appId).length > 0 ? [{ type: "separator" as const }] : []),
            ...linuxLauncherActions(entryMenu.appId).map((a) => ({
              label: a.name,
              onSelect: () => {
                void launchLinuxApp(entryMenu.appId, a.id);
                onClose();
              },
            })),
          ]}
        />
      )}
    </m.div>
  );
}
