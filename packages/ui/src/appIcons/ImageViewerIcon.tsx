import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-rose)";

/** A photo of hills under a sun. */
export function ImageViewerIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="4" y="6" width="16" height="12" rx="1.5" fill="var(--k-icon-paper)" />
      <path d="M5.5 16.5L9.5 11.2 12.5 14.6 14.6 12.4 18.5 16.5Z" fill="var(--k-icon-rose-deep)" />
      <circle cx="15.6" cy="9.4" r="1.6" fill="var(--k-icon-rose-deep)" />
    </AppIconSvg>
  );
}
ImageViewerIcon.tile = TILE;
