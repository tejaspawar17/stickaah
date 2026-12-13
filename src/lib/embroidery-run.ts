/**
 * Runs the embroidery stitch maker in a web worker (falls back to the main
 * thread). Kept apart from embroidery-maker.ts so the worker, which imports
 * embroidery-maker, does not import the module that starts it: that loop
 * made production builds hang.
 */
import { buildEmbroidery, makeKnitTile, type EmbroideryData, type EmbroideryMaps, type KnitTile } from "./embroidery-maker";

function toCanvas(data: Uint8ClampedArray, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
}

/**
 * Rewrites the sticker canvas as flat thread colours and returns the stitch
 * maps. Runs in a worker so the page never freezes (falls back to the main
 * thread if workers aren't available).
 */
export async function embroideryMaker(canvas: HTMLCanvasElement, knit?: KnitTile | true): Promise<EmbroideryMaps> {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  let out: EmbroideryData;
  try {
    const worker = new Worker(new URL("./embroidery.worker.ts", import.meta.url));
    out = await new Promise<EmbroideryData>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<EmbroideryData>) => resolve(e.data);
      worker.onerror = (e) => reject(e);
      worker.postMessage({ px, w, h, knit }, [px.buffer]);
    }).finally(() => worker.terminate());
  } catch {
    out = buildEmbroidery(ctx.getImageData(0, 0, w, h).data, w, h, knit === true ? makeKnitTile() : knit);
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(out.colour), w, h), 0, 0);
  return { normal: toCanvas(out.normal, w, h), ao: toCanvas(out.ao, out.aw, out.ah), fuzz: out.fuzz ? toCanvas(out.fuzz, out.aw, out.ah) : undefined, height: out.height ? toCanvas(out.height, out.aw, out.ah) : undefined };
}

