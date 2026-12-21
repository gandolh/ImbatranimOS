import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-graphite)";

/** A gear. */
export function SettingsIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <circle cx="12" cy="12" r="6.2" fill="var(--k-icon-paper)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(0 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(45 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(90 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(135 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(180 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(225 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(270 12 12)" />
      <rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="var(--k-icon-paper)" transform="rotate(315 12 12)" />
      <circle cx="12" cy="12" r="2.4" fill="var(--k-icon-graphite-deep)" />
    </AppIconSvg>
  );
}
SettingsIcon.tile = TILE;
