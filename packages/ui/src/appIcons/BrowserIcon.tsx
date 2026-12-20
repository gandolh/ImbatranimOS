import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sky)";

/** A globe with a meridian and the equator. */
export function BrowserIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <circle cx="12" cy="12" r="8" fill="var(--k-icon-paper)" />
      <ellipse cx="12" cy="12" rx="3.4" ry="8" fill="none" stroke="var(--k-icon-sky-deep)" strokeWidth="1.5" />
      <path
        d="M4 12H20"
        fill="none"
        stroke="var(--k-icon-sky-deep)"
        strokeWidth="1.5"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
BrowserIcon.tile = TILE;
