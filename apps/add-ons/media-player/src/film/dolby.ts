/** The decoder of Dolby sound: a chunk of its own, loaded for a film that needs it. */
import { registerAc3Decoder } from "@mediabunny/ac3";
// By its path, since the package exports its root alone.
import workerUrl from "../../../../../node_modules/@mediabunny/ac3/dist/bundles/mediabunny-ac3.worker.js?url";

/** Without an address the package starts its worker from a `blob:`, which the desktop's policy refuses. */
export function readyDolby(): void {
  Object.assign(globalThis, { [Symbol.for("@mediabunny/ac3:workerUrl")]: workerUrl });
  registerAc3Decoder();
}
