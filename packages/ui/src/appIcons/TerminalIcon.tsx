import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-ink)";

/** A dark screen with a title band, a prompt chevron and a cursor bar. */
export function TerminalIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path d="M0 6.5V6a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v.5z" fill="var(--k-icon-ink-mid)" />
      <circle cx="5" cy="3.4" r="1.1" fill="var(--k-icon-rose-pastel)" />
      <circle cx="8.4" cy="3.4" r="1.1" fill="var(--k-icon-butter-pastel)" />
      <circle cx="11.8" cy="3.4" r="1.1" fill="var(--k-icon-sage-pastel)" />
      <path
        d="m5.5 10.5 4.5 3.5-4.5 3.5"
        fill="none"
        stroke="var(--k-icon-apricot-pastel)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="12" y="16.3" width="6.5" height="2.4" rx=".6" fill="var(--k-icon-ink-on)" />
    </AppIconSvg>
  );
}
TerminalIcon.tile = TILE;
