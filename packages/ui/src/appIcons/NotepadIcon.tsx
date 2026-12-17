import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sage)";

/** A notepad page with a spiral binding along the top and three written lines. */
export function NotepadIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="4.5" y="4" width="15" height="17" rx="1.5" fill="var(--k-icon-paper)" />
      <path
        d="M7 2.8v3.7M10.33 2.8v3.7M13.67 2.8v3.7M17 2.8v3.7"
        stroke="var(--k-icon-sage-deep)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M7.5 10.5h9M7.5 13.75h9M7.5 17h6"
        stroke="var(--k-icon-paper-on)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </AppIconSvg>
  );
}
NotepadIcon.tile = TILE;
