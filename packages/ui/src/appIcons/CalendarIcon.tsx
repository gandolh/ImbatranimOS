import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-rose)";

/** A page with two ring bumps, a header line and a grid of days. */
export function CalendarIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="5" y="6" width="14" height="14" rx="1.5" fill="var(--k-icon-paper)" />
      <rect x="8" y="4" width="2.25" height="4" rx="1.1" fill="var(--k-icon-paper)" />
      <rect x="13.75" y="4" width="2.25" height="4" rx="1.1" fill="var(--k-icon-paper)" />
      <path
        d="M5 10H19"
        fill="none"
        stroke="var(--k-icon-rose-deep)"
        strokeWidth="1.5"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
      <rect x="7.25" y="12.5" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
      <rect x="11.25" y="12.5" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
      <rect x="15.25" y="12.5" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
      <rect x="7.25" y="16" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
      <rect x="11.25" y="16" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
      <rect x="15.25" y="16" width="1.5" height="1.5" rx="0.3" fill="var(--k-icon-rose-deep)" />
    </AppIconSvg>
  );
}
CalendarIcon.tile = TILE;
