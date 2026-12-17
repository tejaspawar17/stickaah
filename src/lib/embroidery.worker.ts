/// <reference lib="webworker" />
// Runs the embroidery stitch maker off the main thread (see embroidery-maker.ts)
import { buildEmbroidery, makeKnitTile, type KnitTile } from "./embroidery-maker";

self.onmessage = (e: MessageEvent<{ px: Uint8ClampedArray; w: number; h: number; knit?: KnitTile | true }>) => {
  const { px, w, h, knit } = e.data;
  const post = (self as unknown as Worker).postMessage.bind(self);
  // Progress (0-1) for the loader's cut line, at most every ~1%
  let last = -1;
  const out = buildEmbroidery(px, w, h, knit === true ? makeKnitTile() : knit, (done) => {
    if (done - last < 0.01) return;
    last = done;
    post({ progress: done });
  });
  post({ result: out }, [out.colour.buffer, out.normal.buffer, out.ao.buffer, ...(out.fuzz ? [out.fuzz.buffer] : []), ...(out.height ? [out.height.buffer] : [])]);
};
