/**
 * A row's Remove: with a mouse it shows on hover and keyboard focus. A finger has no hover, so on a touch-only screen
 * it shows at rest and is 44 px.
 */
export const REMOVE_BUTTON =
  "text-on-surface-variant hover:text-error flex shrink-0 items-center justify-center p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 " +
  "[@media(hover:none)_and_(pointer:coarse)]:size-target [@media(hover:none)_and_(pointer:coarse)]:opacity-100";
