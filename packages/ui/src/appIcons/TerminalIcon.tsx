import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-graphite)";

/** A screen with a prompt chevron and a cursor bar. */
export function TerminalIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="3" y="5" width="18" height="14" rx="2" fill="var(--k-icon-screen)" />
      <path
        d="M6.5 9l4 3-4 3"
        fill="none"
        stroke="var(--k-icon-graphite-pastel)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="12" y="13.75" width="5.5" height="2.25" rx="0.5" fill="var(--k-icon-paper)" />
    </AppIconSvg>
  );
}
TerminalIcon.tile = TILE;
