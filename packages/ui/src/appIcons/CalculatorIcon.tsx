import { AppIconSvg, type AppIconProps } from "./AppIconSvg";

const TILE = "var(--k-icon-butter)";

/** Four keys with plus, minus, times and equals. */
export function CalculatorIcon({ size, className }: AppIconProps) {
  return (
    <AppIconSvg size={size} className={className} tile={TILE}>
      <rect x="4.5" y="4.5" width="6.75" height="6.75" rx="1.5" fill="var(--k-icon-paper)" />
      <rect x="12.75" y="4.5" width="6.75" height="6.75" rx="1.5" fill="var(--k-icon-paper)" />
      <rect x="4.5" y="12.75" width="6.75" height="6.75" rx="1.5" fill="var(--k-icon-paper)" />
      <rect x="12.75" y="12.75" width="6.75" height="6.75" rx="1.5" fill="var(--k-icon-paper)" />
      <path
        d="M7.875 6.75V9.25M6.625 8H9.125M14.875 8H17.375M6.995 15.245L8.755 17.005M8.755 15.245L6.995 17.005M14.875 15.3H17.375M14.875 17H17.375"
        fill="none"
        stroke="var(--k-icon-butter-deep)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </AppIconSvg>
  );
}
CalculatorIcon.tile = TILE;
