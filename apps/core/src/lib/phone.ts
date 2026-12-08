const PHONE_MAX_WIDTH = 600;

/** The media query for a screen under 600 px wide, the `phone:` variant's width. */
export const PHONE = `(max-width: ${PHONE_MAX_WIDTH - 1}px)`;

export function isPhoneWidth(width: number): boolean {
  return width < PHONE_MAX_WIDTH;
}
