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
