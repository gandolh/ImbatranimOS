import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-butter)";

/** A clock face with two hands. */
export function ClockIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <circle cx="12" cy="12" r="8" fill="var(--k-icon-paper)" />
      <path
        d="M12 7.2V12L15.4 13.9"
        fill="none"
        stroke="var(--k-icon-butter-deep)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
ClockIcon.tile = TILE;
