import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-rose)";

/** A rounded play triangle. */
export function MediaPlayerIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path
        d="M8.6 6.6L18.4 12 8.6 17.4Z"
        fill="var(--k-icon-paper)"
        stroke="var(--k-icon-paper)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
MediaPlayerIcon.tile = TILE;
