import { ThemeIcon, forgetThemeIcons } from "@imbatranim/ui";
import type { AppConfig } from "../../contract";
import { iconThemeFolder, useAppearanceStore } from "../../shared/store/appearanceStore";
import { apiUrl } from "../marketplace/apiUrl";

/**
 * The desktop's icons under a Linux icon theme (Settings → Appearance →
 * Icons): a built-in app's, which the app registry holds, and a file or
 * folder's on the desktop. Every place that draws one follows the choice
 * without knowing of it. With our own set chosen each is our drawing and asks
 * the backend for nothing; under a theme it is the kit's `ThemeIcon`, which
 * Files draws its icons with too.
 */

/** A set that is chosen again is asked again: it may have been removed, or downloaded, since it last answered. */
useAppearanceStore.subscribe((state, before) => {
  if (state.icons !== before.icons) forgetThemeIcons({ keepPictures: state.icons !== "imbatranimos" });
});

/** The sizes the backend answers a file type's icon in. */
const FILE_ICON_SIZES = [16, 24, 32, 48, 128];

/**
 * The size to ask for a file or folder's icon drawn at `drawn` pixels: the closest one up. A phone's list draws at 20
 * and asks for 16, as a desktop's list does: at 24 both themes have a line folder but only full-colour files, which
 * don't belong in one list. The drawings are SVG, so they are sharp at 20 too.
 */
function fileIconSize(drawn: number): number {
  if (drawn <= 20) return 16;
  return FILE_ICON_SIZES.find((size) => size >= drawn) ?? 128;
}

/**
 * The first of `names` the theme in `folder` has, as the backend serves it.
 * With `fileAt`, the pixels it will be drawn at, it is a file or folder's
 * icon; without, an app's.
 */
export function themeIconUrl(folder: string, names: readonly string[], fileAt?: number): string {
  const url = apiUrl("linux-apps/theme-icon");
  url.searchParams.set("theme", folder);
  url.searchParams.set("names", names.join(","));
  if (fileAt !== undefined) {
    url.searchParams.set("size", String(fileIconSize(fileAt)));
    url.searchParams.set("kind", "file");
  }
  return url.href;
}

/** `system.appearance.fileIconUrl`: a file or folder's icon in the chosen set, or null under our own. */
export function fileIconUrl(names: readonly string[], size: number): string | null {
  const folder = iconThemeFolder(useAppearanceStore.getState());
  return folder === null ? null : themeIconUrl(folder, names, size);
}

/**
 * `Own` as an icon a theme can replace. `names` are the icon's names in a
 * theme, the most exact first; with none the icon is always `Own`. The result
 * keeps `tile`, so the desktop and Start draw an app's at the tile's full
 * size, and the theme's image marks itself `data-theme-icon` for the tile's
 * frame to stand down (`packIcon.ts`).
 *
 * With `fileAt` it is a file or folder's icon, and the theme's picture is
 * drawn at that size whatever size `Own` gets: on the desktop `Own` is a line
 * icon in the middle of a white tile, and the picture stands in for both.
 */
export function themedIcon(Own: AppConfig["icon"], names: readonly string[], fileAt?: number): AppConfig["icon"] {
  if (names.length === 0) return Own;
  const id = [...names, fileAt ?? "app"].join(",");
  const Icon: AppConfig["icon"] = (props) => {
    const folder = useAppearanceStore(iconThemeFolder);
    return (
      <ThemeIcon
        url={folder === null ? null : themeIconUrl(folder, names, fileAt)}
        id={id}
        size={fileAt ?? props.size ?? 24}
        className={fileAt === undefined ? props.className : "max-w-none shrink-0"}
      >
        <Own {...props} />
      </ThemeIcon>
    );
  };
  Icon.tile = Own.tile;
  return Icon;
}
