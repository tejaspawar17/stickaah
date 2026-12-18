/**
 * Print files for holographic vinyl (Tejas, 11 Dec). Print shops print
 * see-through CMYK straight onto the holo film, plus an optional white ink
 * layer under anything that should look solid instead of shiny. They ask for:
 *   1. the colour artwork, transparent where only the film should show
 *   2. a white-ink mask: black = print white ink here (a spot channel)
 * Two choices for users: a matte white border around holo art, or the film
 * over the whole sticker.
 */
import { drawSticker, type CutOptions } from "./sticker-art";

export const HOLO_FILMS = ["rainbow", "shattered", "chips", "highlights"] as const;
export type HoloFilm = (typeof HOLO_FILMS)[number];
export const HOLO_FILM_LABEL: Record<HoloFilm, string> = {
  rainbow: "Rainbow",
  shattered: "Shattered glass",
  // Tejas's Blender holos (14 Dec), see blender-finishes.ts
  chips: "Foil chips",
  highlights: "Chips on highlights",
};

/** Where white ink goes under the print (white ink hides the film). */
export const HOLO_WHITES = ["border", "none"] as const;
export type HoloWhite = (typeof HOLO_WHITES)[number];
export const HOLO_WHITE_LABEL: Record<HoloWhite, string> = {
  border: "Matte white border",
  none: "Film all over",
};

type Rect = { x: number; y: number; w: number; h: number };

/**
 * White-ink mask at the sticker canvas size, for the on-screen holo:
 * R = 1 where white ink is printed under the art (no film shows there).
 */
export function holoWhiteMask(
  canvas: HTMLCanvasElement,
  layout: { pad: number; scale: number; artRect?: Rect },
  art: HTMLImageElement | null,
  mode: HoloWhite,
) {
  const { width: w, height: h } = canvas;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  if (mode === "none") return out;
  const shape = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const ap = artAlpha(w, h, layout, art);
  const octx = out.getContext("2d")!;
  const m = octx.createImageData(w, h);
  for (let i = 0; i < ap.length; i += 4) {
    // white ink on the border: inside the sticker, outside the art
    const v = (shape[i + 3] / 255) * (1 - ap[i + 3] / 255);
    m.data[i] = m.data[i + 1] = m.data[i + 2] = Math.round(v * 255);
    m.data[i + 3] = 255;
  }
  octx.putImageData(m, 0, 0);
  return out;
}

function artAlpha(w: number, h: number, layout: { pad: number; scale: number; artRect?: Rect }, art: HTMLImageElement | null) {
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  const actx = a.getContext("2d", { willReadFrequently: true })!;
  const r = layout.artRect;
  if (art && r) {
    actx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
    actx.drawImage(art, r.x, r.y, r.w, r.h);
  }
  return actx.getImageData(0, 0, w, h).data;
}

/**
 * Both print files at the full sticker size (art + border), so they line up
 * with the cut line SVG.
 */
export async function holoPrintFiles(
  artSrc: string,
  opts: { mode: HoloWhite; scale?: number } & CutOptions,
) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = artSrc;
  await img.decode();
  const sticker = document.createElement("canvas");
  const layout = drawSticker(sticker, { borderMm: opts.borderMm, smoothing: opts.smoothing, sizeMm: opts.sizeMm, shape: opts.shape, art: img, scale: opts.scale ?? 6 });
  const w = sticker.width, h = sticker.height;
  const shape = sticker.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;

  // Colour: the art only; the border is film (or white ink), not printed colour
  const colour = document.createElement("canvas");
  colour.width = w;
  colour.height = h;
  const cctx = colour.getContext("2d")!;
  const r = layout.artRect;
  if (r) {
    cctx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
    cctx.drawImage(img, r.x, r.y, r.w, r.h);
  }

  const ap = artAlpha(w, h, layout, img);
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d")!;
  const m = mctx.createImageData(w, h);
  for (let i = 0; i < ap.length; i += 4) {
    const white = opts.mode === "border" ? (shape[i + 3] / 255) * (1 - ap[i + 3] / 255) : 0;
    const v = Math.round(255 * (1 - white));
    m.data[i] = m.data[i + 1] = m.data[i + 2] = v;
    m.data[i + 3] = 255;
  }
  mctx.putImageData(m, 0, 0);
  const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, j) => c.toBlob((b) => (b ? res(b) : j(new Error("toBlob failed"))), "image/png"));
  return { colour: await toBlob(colour), whiteInk: await toBlob(mask) };
}
