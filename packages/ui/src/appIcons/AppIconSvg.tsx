import type { ReactNode } from "react";

/**
 * The props core passes every app icon. A pack icon is drawn in flat fills, so it has no stroke to set and ignores
 * `strokeWidth`.
 */
export type AppIconProps = { size?: number; strokeWidth?: number; className?: string };

type AppIconSvgProps = { size?: number; className?: string; tile: string; children: ReactNode };

/** The svg's own corner, a quarter of its side in Apricot and square in Classic: CSS, so it follows the theme. */
const CORNER = { borderRadius: "var(--k-icon-corner, 25%)" };

/**
 * The frame every icon in the pack shares: a 24-unit grid filled by a tile in the app's colour, the drawing on top.
 * Every colour is a `--k-icon-*` token from core's token blocks, so the pack follows the theme and the mode, never the
 * accent. The rules the drawings follow are in design/icon-pack/DESIGN.md.
 */
export function AppIconSvg({ size = 24, className, tile, children }: AppIconSvgProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={CORNER}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="24" height="24" fill={tile} />
      {children}
    </svg>
  );
}
