import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sky)";

/** An unrolled scroll with rows of log lines. */
export function LogsIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="6" y="5" width="12" height="14" fill="var(--k-icon-sky-on)" />
      <rect x="4" y="3" width="16" height="3.5" rx="1.75" fill="var(--k-icon-sky-on)" />
      <rect x="4" y="17.5" width="16" height="3.5" rx="1.75" fill="var(--k-icon-sky-on)" />
      <path d="M5.75 4.25h12.5M5.75 18.75h12.5" stroke="var(--k-icon-sky-mid)" strokeWidth="1" strokeLinecap="round" />
      <path
        d="M8.25 9h.5M10.75 9h5M8.25 12h.5M10.75 12h3.5M8.25 15h.5M10.75 15h5"
        stroke={TILE}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </AppIconSvg>
  );
}
LogsIcon.tile = TILE;
