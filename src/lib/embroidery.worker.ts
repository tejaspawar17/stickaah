/// <reference lib="webworker" />
// Runs the embroidery stitch maker off the main thread (see embroidery-maker.ts)
import { buildEmbroidery, type KnitTile } from "./embroidery-maker";

self.onmessage = (e: MessageEvent<{ px: Uint8ClampedArray; w: number; h: number; knit?: KnitTile }>) => {
  const { px, w, h, knit } = e.data;
  const out = buildEmbroidery(px, w, h, knit);
  (self as unknown as Worker).postMessage(out, [out.colour.buffer, out.normal.buffer, out.ao.buffer]);
};
