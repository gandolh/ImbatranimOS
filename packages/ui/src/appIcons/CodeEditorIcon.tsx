import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sage)";

/** Angle brackets around a slash. */
export function CodeEditorIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path
        d="M8.75 7.5L4.5 12 8.75 16.5M15.25 7.5L19.5 12 15.25 16.5M13.4 6.4L10.6 17.6"
        fill="none"
        stroke="var(--k-icon-paper)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
CodeEditorIcon.tile = TILE;
