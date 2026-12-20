import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-apricot)";

/** A folder with its tab, the front's top edge cut across it. */
export function FileManagerIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path d="M4 9V7Q4 5.5 5.5 5.5H9.3Q9.9 5.5 10.3 5.9L11.9 7.5H4Z" fill="var(--k-icon-paper)" />
      <rect x="4" y="7" width="16" height="12" rx="1.5" fill="var(--k-icon-paper)" />
      <path
        d="M4 10.75H20"
        fill="none"
        stroke="var(--k-icon-apricot-deep)"
        strokeWidth="1.5"
        strokeLinecap="butt"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
FileManagerIcon.tile = TILE;
