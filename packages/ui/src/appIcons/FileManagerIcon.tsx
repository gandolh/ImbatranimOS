import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-apricot)";

/** An open folder with a sheet of paper in it. */
export function FileManagerIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path
        d="M3.5 18V5.5A1.5 1.5 0 0 1 5 4h3.3a1.5 1.5 0 0 1 1.2.6L10.7 6H19a1.5 1.5 0 0 1 1.5 1.5V18z"
        fill="var(--k-icon-apricot-mid)"
      />
      <rect x="6" y="7" width="12" height="7" rx=".75" fill="var(--k-icon-paper)" />
      <path d="M8 8.6h8M8 10.2h5" stroke="var(--k-icon-ink-mid)" strokeWidth="1" strokeLinecap="round" />
      <path
        d="M2.5 12.5A1.5 1.5 0 0 1 4 11h16a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5z"
        fill="var(--k-icon-apricot-on)"
        stroke={TILE}
      />
    </AppIconSvg>
  );
}
FileManagerIcon.tile = TILE;
