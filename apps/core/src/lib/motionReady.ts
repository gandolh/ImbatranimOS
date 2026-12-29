let ready = false;

/** Fetches framer-motion's animation code, for `LazyMotion`, and remembers that it has come. */
export async function motionFeatures() {
  const { domMax } = await import("./motionFeatures");
  ready = true;
  return domMax;
}

/**
 * Whether that code has come. Until then nothing takes an `m.div` from its `initial` look to its `animate` one, so what
 * begins at `opacity: 0` can't be seen.
 */
export function motionReady(): boolean {
  return ready;
}
