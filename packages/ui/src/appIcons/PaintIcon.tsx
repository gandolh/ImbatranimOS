import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-apricot)";

/** A palette with a thumb bite and three paint dots. */
export function PaintIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path d="M17.08 18.18A8 8 0 1 1 19.95 12.92A3 3 0 0 0 17.08 18.18Z" fill="var(--k-icon-paper)" />
      <circle cx="8.1" cy="12.6" r="1.6" fill="var(--k-icon-apricot-deep)" />
      <circle cx="9.6" cy="8" r="1.6" fill="var(--k-icon-apricot-deep)" />
      <circle cx="14.2" cy="7.8" r="1.6" fill="var(--k-icon-apricot-deep)" />
    </AppIconSvg>
  );
}
PaintIcon.tile = TILE;
