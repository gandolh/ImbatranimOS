import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sky)";

/** Two panes side by side, minus on the left and plus on the right. */
export function DiffIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="4" y="5" width="7.25" height="14" rx="1.5" fill="var(--k-icon-paper)" />
      <rect x="12.75" y="5" width="7.25" height="14" rx="1.5" fill="var(--k-icon-paper)" />
      <path
        d="M6.5 12H8.75M15.25 12H17.5M16.375 10.875V13.125"
        fill="none"
        stroke="var(--k-icon-sky-deep)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
DiffIcon.tile = TILE;
