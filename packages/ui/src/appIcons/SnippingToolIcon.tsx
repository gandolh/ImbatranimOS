import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-apricot)";

/** Open scissors. */
export function SnippingToolIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <path
        d="M9.9 14.4L16.4 4.6M14.1 14.4L7.6 4.6"
        fill="none"
        stroke="var(--k-icon-paper)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="16.6" r="2.75" fill="none" stroke="var(--k-icon-paper)" strokeWidth="2.5" />
      <circle cx="16" cy="16.6" r="2.75" fill="none" stroke="var(--k-icon-paper)" strokeWidth="2.5" />
    </AppIconSvg>
  );
}
SnippingToolIcon.tile = TILE;
