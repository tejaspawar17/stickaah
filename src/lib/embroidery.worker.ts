/// <reference lib="webworker" />
// Runs the embroidery stitch maker off the main thread (see embroidery-maker.ts)
import { buildEmbroidery } from "./embroidery-maker";

self.onmessage = (e: MessageEvent<{ px: Uint8ClampedArray; w: number; h: number }>) => {
  const { px, w, h } = e.data;
  const out = buildEmbroidery(px, w, h);
  (self as unknown as Worker).postMessage(out, [out.colour.buffer, out.normal.buffer, out.ao.buffer]);
};
