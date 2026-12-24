import { useSyncExternalStore } from "react";
import type { AppConfig } from "../../contract";
import { iconThemeFolder, useAppearanceStore } from "../../shared/store/appearanceStore";
import { apiUrl } from "../marketplace/apiUrl";

/**
 * A built-in app's icon under a Linux icon theme (Settings → Appearance →
 * Icons). The app registry holds it, so every place that draws `app.icon`
 * follows the choice without knowing of it. With our own set chosen it is the
 * pack's drawing and asks the backend for nothing. Under a theme it is an
 * `<img>` of the theme's file; our drawing stays up while that loads, and for
 * good when the theme has no such icon.
 */

/** What the backend answered for a theme's icon, by its address. No entry: still loading. */
const answers = new Map<string, "loaded" | "failed">();
/** The theme image an icon shows now, by its names. It stays up while the mode's other variant loads. */
const shown = new Map<string, string>();
/** The loaded images, kept so the browser has their pixels at hand for the next place that draws one. */
const kept = new Map<string, HTMLImageElement>();
const listeners = new Set<() => void>();
let version = 0;

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** A set that is chosen again is asked again: it may have been removed, or downloaded, since it last answered. */
useAppearanceStore.subscribe((state, before) => {
  if (state.icons === before.icons) return;
  answers.clear();
  kept.clear();
  if (state.icons === "imbatranimos") shown.clear();
  changed();
});

/** The first of `names` the theme in `folder` has, as the backend serves it. */
export function themeIconUrl(folder: string, names: readonly string[]): string {
  const url = apiUrl("linux-apps/theme-icon");
  url.searchParams.set("theme", folder);
  url.searchParams.set("names", names.join(","));
  return url.href;
}

/**
 * `Pack` as an icon a theme can replace. `names` are the icon's names in a
 * theme, the file name first, then the aliases; with none the app always
 * shows `Pack`. The result keeps `tile`, so the desktop and Start draw it at
 * the tile's full size, and the theme's image marks itself `data-theme-icon`
 * for the tile's frame to stand down (`packIcon.ts`).
 */
export function themedIcon(Pack: AppConfig["icon"], names: readonly string[]): AppConfig["icon"] {
  if (names.length === 0) return Pack;
  const key = names.join(",");
  const Icon: AppConfig["icon"] = (props) => {
    const folder = useAppearanceStore(iconThemeFolder);
    useSyncExternalStore(subscribe, () => version);
    if (folder === null) return <Pack {...props} />;
    const url = themeIconUrl(folder, names);
    const answer = answers.get(url);
    if (answer === "failed") return <Pack {...props} />;
    const { size = 24, className } = props;
    const loaded = answer === "loaded";
    const before = loaded ? undefined : shown.get(key);
    const image = { width: size, height: size, alt: "", draggable: false, className, "data-theme-icon": "" };
    return (
      <>
        {!loaded && (before === undefined ? <Pack {...props} /> : <img key={before} src={before} {...image} />)}
        <img
          key={url}
          src={url}
          {...(loaded ? image : { alt: "", style: { display: "none" } })}
          onLoad={(event) => {
            if (answers.get(url) === "loaded") return;
            answers.set(url, "loaded");
            shown.set(key, url);
            kept.set(url, event.currentTarget);
            changed();
          }}
          onError={() => {
            answers.set(url, "failed");
            shown.delete(key);
            kept.delete(url);
            changed();
          }}
        />
      </>
    );
  };
  Icon.tile = Pack.tile;
  return Icon;
}
