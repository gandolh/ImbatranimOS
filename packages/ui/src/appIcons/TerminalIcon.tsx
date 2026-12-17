import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-ink)";

/** A dark screen with a window's three dots, a prompt chevron and a cursor bar. */
export function TerminalIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <circle cx="5.5" cy="5.5" r="1.1" fill="var(--k-icon-rose-pastel)" />
      <circle cx="8.9" cy="5.5" r="1.1" fill="var(--k-icon-butter-pastel)" />
      <circle cx="12.3" cy="5.5" r="1.1" fill="var(--k-icon-sage-pastel)" />
      <path
        d="m5.5 11 4.5 3.5-4.5 3.5"
        fill="none"
        stroke="var(--k-icon-apricot-pastel)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="12" y="16.8" width="6.5" height="2.4" rx=".6" fill="var(--k-icon-ink-on)" />
    </AppIconSvg>
  );
}
TerminalIcon.tile = TILE;
