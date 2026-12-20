import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-butter)";

/** A note with its corner folded and two lines. */
export function StickyNotesIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path d="M6.5 5H17.5Q19 5 19 6.5V14L14 19H6.5Q5 19 5 17.5V6.5Q5 5 6.5 5Z" fill="var(--k-icon-paper)" />
      <path d="M19 14H15.5Q14 14 14 15.5V19Z" fill="var(--k-icon-butter-deep)" />
      <path
        d="M8 9H16M8 12.25H13"
        fill="none"
        stroke="var(--k-icon-butter-deep)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
StickyNotesIcon.tile = TILE;
