/**
 * On a phone Calculator fills the screen, so its keys take the height under the display rather than leaving it empty,
 * as Android's calculator does. Under 600 px the display keeps the height its value needs and every key row grows by
 * the same share; a row never shrinks below its keys' own height (44 px on a touch-only screen, through the kit's
 * Button). On a wider screen the window keeps its default layout, the display taking the spare height.
 */
export const PHONE_FILL = {
  /** The display: only the height its value needs. */
  display: "max-[600px]:flex-none",
  /**
   * A block of key rows that grows by one share per row it holds (a grid's rows then share it evenly). Its keys centre
   * their labels, which a tall key needs.
   */
  rows1: "max-[600px]:grow max-[600px]:*:justify-center",
  rows6: "max-[600px]:grow-[6] max-[600px]:*:justify-center",
  /** A key with a fixed height of its own grows with its row instead, keeping that height as its least. */
  key: "max-[600px]:h-auto",
} as const;
