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
/**
 * Finished results, so going back to a finish the same art already had is
 * instant instead of rebuilding every stitch (Tejas, 14 Dec: slow to load).
 * Keyed by the caller (art, border, smoothing, finish); a few kept at most.
 */
const CACHE = new Map<string, { colour: ImageData; maps: EmbroideryMaps }>();
const CACHE_MAX = 6;

/** Builds already running, so a second redraw (e.g. once fonts load) waits for the same one. */
const RUNNING = new Map<string, { promise: Promise<EmbroideryData>; listeners: Set<(p: number) => void> }>();

/**
 * @param onStart called only when a real (slow) stitch build starts, not for
 *   finished results that are reused
 * @param onProgress the stitch maker's real progress, 0-1
 */
export async function embroideryMaker(
  canvas: HTMLCanvasElement,
  knit?: KnitTile | true,
  cacheKey?: string,
  { onStart, onProgress }: { onStart?: () => void; onProgress?: (p: number) => void } = {},
): Promise<EmbroideryMaps> {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const key = cacheKey ? `${cacheKey}|${w}x${h}` : undefined;
  const hit = key ? CACHE.get(key) : undefined;
  if (hit) {
    ctx.putImageData(hit.colour, 0, 0);
    return hit.maps;
  }
  onStart?.();
  let run = key ? RUNNING.get(key) : undefined;
  if (!run) {
    const listeners = new Set<(p: number) => void>();
    const progress = (p: number) => listeners.forEach((l) => l(p));
    const px = ctx.getImageData(0, 0, w, h).data;
    const promise = (async () => {
      try {
        const worker = new Worker(new URL("./embroidery.worker.ts", import.meta.url));
        return await new Promise<EmbroideryData>((resolve, reject) => {
          worker.onmessage = (e: MessageEvent<{ progress?: number; result?: EmbroideryData }>) => {
            if (e.data.result) resolve(e.data.result);
            else if (e.data.progress !== undefined) progress(e.data.progress);
          };
          worker.onerror = (e) => reject(e);
          worker.postMessage({ px, w, h, knit }, [px.buffer]);
        }).finally(() => worker.terminate());
      } catch {
        return buildEmbroidery(ctx.getImageData(0, 0, w, h).data, w, h, knit === true ? makeKnitTile() : knit);
      }
    })();
    run = { promise, listeners };
    if (key) {
      RUNNING.set(key, run);
      promise.finally(() => RUNNING.delete(key)).catch(() => {});
    }
  }
  if (onProgress) run.listeners.add(onProgress);
  let out: EmbroideryData;
  try {
    out = await run.promise;
  } finally {
    if (onProgress) run.listeners.delete(onProgress);
  }
  const cached = key ? CACHE.get(key) : undefined;
  if (cached) {
    ctx.putImageData(cached.colour, 0, 0);
    return cached.maps;
  }
  const colour = new ImageData(new Uint8ClampedArray(out.colour), w, h);
  ctx.putImageData(colour, 0, 0);
  const maps: EmbroideryMaps = { normal: toCanvas(out.normal, w, h), ao: toCanvas(out.ao, out.aw, out.ah), fuzz: out.fuzz ? toCanvas(out.fuzz, out.aw, out.ah) : undefined, height: out.height ? toCanvas(out.height, out.aw, out.ah) : undefined };
  if (key) {
    CACHE.set(key, { colour, maps });
    if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value!);
  }
  return maps;
}
