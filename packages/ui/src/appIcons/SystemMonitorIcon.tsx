import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sage)";

/** A screen with a pulse graph. */
export function SystemMonitorIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="3" y="5" width="18" height="14" rx="2" fill="var(--k-icon-screen)" />
      <path
        d="M5.75 13H8.25L10.25 8.75 13.25 16.25 15.1 11.5 16.4 13H18.25"
        fill="none"
        stroke="var(--k-icon-sage-pastel)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
SystemMonitorIcon.tile = TILE;
