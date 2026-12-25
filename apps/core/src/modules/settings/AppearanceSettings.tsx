import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, Image, Monitor, Moon, Sun } from "lucide-react";
import { BrowserIcon, FileManagerIcon, Radio, RadioGroup, TerminalIcon } from "@imbatranim/ui";
import { cn } from "@imbatranim/ui";
import {
  ACCENT_PRESETS,
  ICON_SET_IDS,
  ICON_THEMES,
  THEME_IDS,
  accentSwatch,
  useAppearanceStore,
  type IconSetId,
  type ModePreference,
  type ThemeId,
} from "../../shared/store/appearanceStore";
import { THEME_ICON_NAMES } from "../../manifest";
import { themeIconUrl } from "../linux-windows/themeIcon";
import {
  downloadIconTheme,
  iconThemesQuery,
  installedThemes,
  linuxAppsJobQuery,
  useIconDownload,
} from "./iconDownload";
import { useJobEnded } from "./jobEnded";
import { useCurrentWallpaper, useWallpaperStore } from "../../shared/store/wallpaperStore";
import { WALLPAPERS, wallpaperById } from "../../shared/components/desktop/wallpapers";

const THEME_NAMES: Record<ThemeId, string> = { apricot: "Apricot", classic: "Classic" };

const MODES: { id: ModePreference; name: string; icon: typeof Moon }[] = [
  { id: "light", name: "Light", icon: Sun },
  { id: "dark", name: "Dark", icon: Moon },
  { id: "system", name: "System", icon: Monitor },
];

const OWN_ICONS = "ImbatranimOS";

/** The three apps each icon set shows as its sample. */
const SAMPLE_APPS = ["terminal", "file-manager", "browser"];
const OWN_SAMPLE = [TerminalIcon, FileManagerIcon, BrowserIcon];
const SAMPLE_SIZE = 28;
/**
 * The sample's row. On a card too narrow to hold three icons beside the chosen badge (a phone, a narrow window) the
 * icons sit under the badge instead of behind it.
 */
const SAMPLE_ROW =
  "flex h-[64px] w-full items-center justify-center gap-2 @max-[168px]:items-end @max-[168px]:gap-1 @max-[168px]:pb-[8px]";

function iconSetName(id: IconSetId): string {
  return id === "imbatranimos" ? OWN_ICONS : ICON_THEMES[id].name;
}

const FOCUS_RING =
  "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-container-low outline-none";

const OPTION = "border-outline bg-surface-container text-on-surface hover:bg-surface-container-high";

function cardEdge(chosen: boolean): string {
  return cn(
    "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-inset",
    chosen
      ? "after:ring-primary after:ring-2"
      : "after:ring-outline-variant after:ring-1 group-hover:after:ring-outline",
  );
}

/**
 * Settings → Appearance: Theme, Mode, Accent, Wallpaper, Icons, top to bottom
 * (decisions-themes.md, 2026-11-02 and 2026-12-22). Accent and Wallpaper list
 * the current theme's options; choosing a theme brings back that theme's own
 * saved accent and wallpaper. Each group is a radio group: Tab reaches its
 * chosen option, the arrow keys move between options, Space or Enter chooses.
 */
export function AppearanceSettings() {
  const theme = useAppearanceStore((s) => s.theme);
  const accent = useAppearanceStore((s) => s.accents[s.theme]);
  const setTheme = useAppearanceStore((s) => s.setTheme);
  const modePreference = useAppearanceStore((s) => s.modePreference);
  const setModePreference = useAppearanceStore((s) => s.setModePreference);
  const setAccent = useAppearanceStore((s) => s.setAccent);
  const wallpaper = useCurrentWallpaper();
  const setWallpaper = useWallpaperStore((s) => s.setWallpaper);
  const icons = useAppearanceStore((s) => s.icons);
  const mode = useAppearanceStore((s) => s.mode);
  const iconSets = useIconSets();

  return (
    <>
      <Group label="Theme" value={theme} onValueChange={setTheme} className="gap-double flex flex-wrap">
        {THEME_IDS.map((id) => (
          <ThemeCard key={id} id={id} chosen={theme === id} />
        ))}
      </Group>

      <Group
        label="Mode"
        value={modePreference}
        onValueChange={setModePreference}
        className="gap-window-padding phone:gap-2 flex"
      >
        {MODES.map((m) => {
          const Icon = m.icon;
          const chosen = modePreference === m.id;
          return (
            <Option
              key={m.id}
              value={m.id}
              className={cn(
                "[@media(hover:none)_and_(pointer:coarse)]:min-h-target rounded-control text-control flex h-[40px] flex-1 items-center justify-center gap-2 border px-[12px] font-semibold",
                "phone:h-[48px] phone:gap-1 phone:px-[8px]",
                FOCUS_RING,
                chosen ? "border-primary bg-primary-container text-on-primary-container" : OPTION,
              )}
            >
              <Icon size={15} strokeWidth={1.75} />
              {m.name}
            </Option>
          );
        })}
      </Group>

      <Group label="Accent" value={accent} onValueChange={setAccent} className="flex flex-wrap gap-2">
        {ACCENT_PRESETS[theme].map((preset) => {
          const chosen = accent === preset.id;
          return (
            <Option
              key={preset.id}
              value={preset.id}
              title={preset.name}
              className={cn(
                "[@media(hover:none)_and_(pointer:coarse)]:min-h-target group rounded-control phone:h-[48px] flex h-[40px] items-center gap-2 border pr-[12px] pl-[8px]",
                FOCUS_RING,
                chosen ? "border-primary bg-surface-container-high ring-primary ring-1 ring-inset" : OPTION,
              )}
            >
              <span
                className="rounded-item flex h-[24px] w-[24px] items-center justify-center"
                style={{ backgroundColor: accentSwatch(preset).fill, color: accentSwatch(preset).on }}
              >
                {chosen && <Check size={13} strokeWidth={3} />}
              </span>
              <span className="text-on-surface text-control font-semibold">{preset.name}</span>
            </Option>
          );
        })}
      </Group>

      <Group
        label="Wallpaper"
        value={wallpaper}
        onValueChange={setWallpaper}
        className="gap-double phone:gap-2 grid grid-cols-3"
      >
        {WALLPAPERS[theme].map((wp) => {
          const chosen = wallpaper === wp.id;
          return (
            <Option
              key={wp.id}
              value={wp.id}
              className={cn(
                "group rounded-control bg-surface-container relative flex flex-col overflow-hidden",
                cardEdge(chosen),
                FOCUS_RING,
              )}
            >
              <div className="aspect-[16/7] w-full" style={wp.preview} />
              {chosen && <ChosenBadge />}
              <div className="border-outline-variant bg-surface-container gap-half phone:px-[4px] flex items-center border-t px-[12px] py-[8px]">
                <Image size={14} strokeWidth={1.75} className="text-on-surface-variant phone:hidden shrink-0" />
                <span className="text-on-surface text-control font-semibold">{wp.name}</span>
              </div>
            </Option>
          );
        })}
      </Group>

      <Group
        label="Icons"
        value={icons}
        onValueChange={iconSets.choose}
        className="gap-double phone:gap-2 grid grid-cols-3"
        last
      >
        {ICON_SET_IDS.map((id) => {
          const chosen = icons === id;
          const downloaded = id === "imbatranimos" || iconSets.installed.includes(id);
          return (
            <Option
              key={id}
              value={id}
              className={cn(
                "group rounded-control bg-surface-container @container relative flex flex-col overflow-hidden text-left",
                cardEdge(chosen),
                FOCUS_RING,
              )}
            >
              <span className={SAMPLE_ROW} aria-hidden="true">
                {id === "imbatranimos" ? (
                  OWN_SAMPLE.map((Icon, i) => <Icon key={SAMPLE_APPS[i]} size={SAMPLE_SIZE} />)
                ) : downloaded ? (
                  SAMPLE_APPS.map((app) => (
                    <img
                      key={app}
                      src={themeIconUrl(`${ICON_THEMES[id].folder}-${mode}`, THEME_ICON_NAMES[app] ?? [])}
                      width={SAMPLE_SIZE}
                      height={SAMPLE_SIZE}
                      alt=""
                      draggable={false}
                    />
                  ))
                ) : (
                  <Download size={20} strokeWidth={1.75} className="text-on-surface-variant" />
                )}
              </span>
              {chosen && <ChosenBadge />}
              <span className="border-outline-variant bg-surface-container phone:px-[4px] flex flex-col border-t px-[12px] py-[8px]">
                <span className="text-on-surface text-control font-semibold">{iconSetName(id)}</span>
                <span className="text-on-surface-variant text-label">
                  {id === "imbatranimos"
                    ? "Built in"
                    : iconSets.downloading === id
                      ? "Downloading…"
                      : downloaded
                        ? "Downloaded"
                        : `Downloads ${ICON_THEMES[id].download}`}
                </span>
              </span>
            </Option>
          );
        })}
      </Group>
      {iconSets.downloading && (
        <p role="status" className="font-ui text-on-surface-variant text-label mt-base">
          Downloading {iconSetName(iconSets.downloading)}. The icons change when it is here.
          {iconSets.progress && <span className="block truncate font-mono">{iconSets.progress}</span>}
        </p>
      )}
      {iconSets.failure && (
        <p role="alert" className="text-error text-control mt-base">
          {iconSets.failure}
        </p>
      )}
    </>
  );
}

/**
 * The Icons row's dealings with the backend: which themes are installed, and the download of one that isn't, which
 * iconDownload.ts carries on with Settings closed. A job started elsewhere, by Linux apps in this same window, may have
 * taken a theme away: a choice whose theme is gone goes back to our own.
 */
function useIconSets() {
  const qc = useQueryClient();
  const setIcons = useAppearanceStore((s) => s.setIcons);
  const download = useIconDownload();
  const themes = useQuery(iconThemesQuery);
  const installed = installedThemes(themes.data);

  // The pane asks for no job itself: it reads the answers that Linux apps and a download get.
  const job = useQuery({ ...linuxAppsJobQuery, enabled: false });
  useJobEnded(job.data ?? null, () => {
    void themes.refetch({ cancelRefetch: false }).then(({ data }) => {
      const { icons } = useAppearanceStore.getState();
      if (Array.isArray(data) && icons !== "imbatranimos" && !installedThemes(data).includes(icons)) {
        setIcons("imbatranimos");
      }
    });
  });

  // A failure that was on the screen goes when Settings closes; one that comes later waits for the next opening.
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      // After React's strict mode has mounted the pane a second time.
      setTimeout(() => {
        if (!open.current) useIconDownload.setState({ failure: null });
      });
    };
  }, []);

  const choose = (id: IconSetId) => {
    if (download.downloading !== null) return;
    useIconDownload.setState({ failure: null });
    if (id === "imbatranimos" || installed.includes(id)) setIcons(id);
    else void downloadIconTheme(id, qc);
  };

  return { ...download, installed, choose };
}

function ThemeCard({ id, chosen }: { id: ThemeId; chosen: boolean }) {
  const mode = useAppearanceStore((s) => s.mode);
  const accentId = useAppearanceStore((s) => s.accents[id]);
  const wallpaperId = useWallpaperStore((s) => s.wallpapers[id]);
  const presets = ACCENT_PRESETS[id];
  const colours = (presets.find((p) => p.id === accentId) ?? presets[0])[mode];
  const scope = {
    "--accent": colours.strong,
    "--accent-on": colours.strongOn,
    "--accent-soft": colours.soft,
    "--accent-soft-on": colours.softOn,
    ...wallpaperById(wallpaperId).preview,
  } as CSSProperties;

  return (
    <Option
      value={id}
      aria-label={`${THEME_NAMES[id]} theme`}
      className={cn(
        "group gap-base phone:w-[calc(50%-8px)] flex w-[140px] flex-col text-left",
        "focus-visible:ring-primary focus-visible:ring-offset-surface-container-low rounded-control outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
      )}
    >
      <span className={cn("rounded-control relative block aspect-[132/80] w-full overflow-hidden", cardEdge(chosen))}>
        <span data-os-theme={id} data-theme={mode} className="absolute inset-0" style={scope}>
          <span
            className="absolute overflow-hidden"
            style={{
              left: "18%",
              top: "14%",
              width: "58%",
              height: "58%",
              background: "var(--k-surface-container-lowest)",
              border: "1px solid var(--k-outline-variant)",
              borderRadius: "calc(var(--k-radius-window) * 0.4)",
            }}
          >
            <span
              className="block"
              style={{
                height: "22%",
                background: "var(--k-surface-container-high)",
                borderBottom: "1px solid var(--k-outline-variant)",
              }}
            />
            <span
              className="block"
              style={{
                width: "45%",
                height: 6,
                margin: "7px 6px 4px",
                background: "var(--accent-soft)",
                borderRadius: "calc(var(--k-radius-control) * 0.4)",
              }}
            />
            <span
              className="block"
              style={{
                width: "66%",
                height: 4,
                margin: "0 6px",
                background: "var(--k-outline-variant)",
                borderRadius: "calc(var(--k-radius-control) * 0.4)",
              }}
            />
          </span>
          <span
            className="absolute inset-x-0 bottom-0"
            style={{
              height: "14%",
              background: "var(--k-surface-container-low)",
              borderTop: "1px solid var(--k-outline-variant)",
            }}
          />
        </span>
        {chosen && <ChosenBadge />}
      </span>
      <span className="text-on-surface text-control font-semibold">{THEME_NAMES[id]}</span>
    </Option>
  );
}

function ChosenBadge() {
  return (
    <span className="bg-primary-container text-on-primary-container rounded-item border-primary absolute top-[6px] right-[6px] flex h-[20px] w-[20px] items-center justify-center border">
      <Check size={12} strokeWidth={3} />
    </span>
  );
}

function Group<Value extends string>({
  label,
  className,
  last = false,
  value,
  onValueChange,
  children,
}: {
  label: string;
  className: string;
  last?: boolean;
  value: Value;
  onValueChange: (value: Value) => void;
  children: ReactNode;
}) {
  const labelId = useId();

  return (
    <div className={last ? undefined : "mb-double"}>
      <p id={labelId} className="font-ui text-on-surface-variant text-label mb-base font-semibold">
        {label}
      </p>
      <RadioGroup<Value> aria-labelledby={labelId} value={value} onValueChange={onValueChange} className={className}>
        {children}
      </RadioGroup>
    </div>
  );
}

function Option({
  value,
  className,
  children,
  ...rest
}: {
  value: string;
  className: string;
  children: ReactNode;
  title?: string;
  "aria-label"?: string;
}) {
  return (
    <Radio value={value} className={className} {...rest}>
      {children}
    </Radio>
  );
}
