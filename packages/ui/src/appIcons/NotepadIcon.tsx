import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-paper)";

/** A notepad page with a spiral binding along the top and three written lines. */
export function NotepadIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path d="M0 6a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6z" fill="var(--k-icon-paper-mid)" />
      <path
        d="M5 2.5v5M8.5 2.5v5M12 2.5v5M15.5 2.5v5M19 2.5v5"
        stroke="var(--k-icon-sky-deep)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M6.5 11.5h11M6.5 15h11M6.5 18.5h7"
        stroke="var(--k-icon-paper-on)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </AppIconSvg>
  );
}
NotepadIcon.tile = TILE;
