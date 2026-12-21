import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-sky)";

/** A screen with three rows of output, each a dot and a line. */
export function LogsIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="3" y="5" width="18" height="14" rx="2" fill="var(--k-icon-screen)" />
      <circle cx="6.75" cy="8.75" r="1.1" fill="var(--k-icon-sky-pastel)" />
      <circle cx="6.75" cy="12" r="1.1" fill="var(--k-icon-sky-pastel)" />
      <circle cx="6.75" cy="15.25" r="1.1" fill="var(--k-icon-sky-pastel)" />
      <path
        d="M9.5 8.75H17.5M9.5 12H15.5M9.5 15.25H16.75"
        fill="none"
        stroke="var(--k-icon-paper)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
LogsIcon.tile = TILE;
