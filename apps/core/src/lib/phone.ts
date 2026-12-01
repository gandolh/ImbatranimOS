const PHONE_MAX_WIDTH = 600;

export function isPhoneWidth(width: number): boolean {
  return width < PHONE_MAX_WIDTH;
}
