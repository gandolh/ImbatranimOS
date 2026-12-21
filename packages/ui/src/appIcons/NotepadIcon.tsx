import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sage)";

/** A page with four binding holes and three lines. */
export function NotepadIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="6" y="4" width="12" height="16" rx="1.5" fill="var(--k-icon-paper)" />
      <circle cx="8.4" cy="6.6" r="0.85" fill="var(--k-icon-sage-deep)" />
      <circle cx="10.8" cy="6.6" r="0.85" fill="var(--k-icon-sage-deep)" />
      <circle cx="13.2" cy="6.6" r="0.85" fill="var(--k-icon-sage-deep)" />
      <circle cx="15.6" cy="6.6" r="0.85" fill="var(--k-icon-sage-deep)" />
      <path
        d="M8.75 10.5H15.25M8.75 13.5H15.25M8.75 16.5H12.75"
        fill="none"
        stroke="var(--k-icon-sage-deep)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
NotepadIcon.tile = TILE;
