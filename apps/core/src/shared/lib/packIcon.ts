import type { AppConfig } from "../../contract";

/** A built-in app's icon from the kit's pack brings its own tile; a lucide glyph has none and sits on a white one. */
export function isPackIcon(icon: AppConfig["icon"]): boolean {
  return icon.tile !== undefined;
}

/**
 * The frame of a pack icon drawn as the tile itself, at the tile's full size: the icon's own corner and the raised
 * tile's shadow, which separates it from a busy wallpaper. The icon fills it, so the frame has no fill of its own.
 *
 * An icon drawn from a Linux icon theme (`themeIcon.tsx` marks its image `data-theme-icon`) has a shape of its own
 * and brings no tile of ours: around it the frame clips nothing and drops its shadow and Classic's ring. The frame
 * asks the image, not the app, because the same app shows our drawing again while the theme's file loads or is
 * missing.
 */
export const PACK_TILE =
  "flex shrink-0 overflow-hidden rounded-(--k-icon-corner) shadow-(--k-shadow-tile) has-[img[data-theme-icon]]:overflow-visible has-[img[data-theme-icon]]:shadow-none has-[img[data-theme-icon]]:ring-0";

/**
 * The same for the white tile around a file or folder's line icon: a theme's picture takes the tile's place, and its
 * selection is the edge a pack icon's frame gets.
 */
export const GLYPH_TILE =
  "has-[img[data-theme-icon]]:border-transparent has-[img[data-theme-icon]]:bg-transparent has-[img[data-theme-icon]]:shadow-none";
export const GLYPH_TILE_SELECTED =
  "has-[img[data-theme-icon]]:rounded-(--k-icon-corner) has-[img[data-theme-icon]]:outline-2 has-[img[data-theme-icon]]:outline-offset-2 has-[img[data-theme-icon]]:outline-primary";
