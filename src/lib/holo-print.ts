/**
 * Print files for holographic vinyl (Tejas, 10 Dec). Print shops print
 * see-through CMYK straight onto the holo film, plus an optional white ink
 * layer under anything that should look solid instead of shiny. They ask for:
 *   1. the colour artwork, transparent where only the film should show
 *   2. a white-ink mask: black = print white ink here (a spot channel)
 * The default mask puts white under the darkest inks (eyes, outlines), so
 * they stay crisp, and leaves the rest holographic, like the on-screen look.
 */
export const HOLO_FILMS = ["rainbow", "sparkle", "shattered", "spun"] as const;
export type HoloFilm = (typeof HOLO_FILMS)[number];
/** Films offered in the picker (Tejas, 10 Dec). Sparkle and Spun stay in code. */
export const HOLO_FILMS_SHOWN: readonly HoloFilm[] = ["rainbow", "shattered"];
export const HOLO_FILM_LABEL: Record<HoloFilm, string> = {
  rainbow: "Rainbow",
  sparkle: "Sparkle",
  shattered: "Shattered glass",
  spun: "Spun",
};

/** Where white ink goes under the print (white ink hides the film). */
export const HOLO_WHITES = ["none", "border", "darks", "border-darks", "art"] as const;
export type HoloWhite = (typeof HOLO_WHITES)[number];
export const HOLO_WHITE_LABEL: Record<HoloWhite, string> = {
  none: "All film",
  border: "White border",
  darks: "Solid darks",
  "border-darks": "White border + darks",
  art: "Film border only",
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
  whiteBelow = 0.3,
) {
  const { width: w, height: h } = canvas;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  if (mode === "none") return out;
  const shape = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  const actx = a.getContext("2d", { willReadFrequently: true })!;
  const r = layout.artRect;
  if (art && r) {
    actx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
    actx.drawImage(art, r.x, r.y, r.w, r.h);
  }
  const ap = actx.getImageData(0, 0, w, h).data;
  const octx = out.getContext("2d")!;
  const m = octx.createImageData(w, h);
  for (let i = 0; i < ap.length; i += 4) {
    const inShape = shape[i + 3] / 255;
    const inArt = ap[i + 3] / 255;
    const lum = (ap[i] * 0.3 + ap[i + 1] * 0.59 + ap[i + 2] * 0.11) / 255;
    const dark = inArt * Math.min(1, Math.max(0, (whiteBelow + 0.1 - lum) / 0.1));
    let v = 0;
    if (mode === "border" || mode === "border-darks") v = Math.max(v, inShape * (1 - inArt));
    if (mode === "darks" || mode === "border-darks") v = Math.max(v, dark);
    if (mode === "art") v = inArt;
    m.data[i] = m.data[i + 1] = m.data[i + 2] = Math.round(v * 255);
    m.data[i + 3] = 255;
  }
  octx.putImageData(m, 0, 0);
  return out;
}

export async function holoPrintFiles(artSrc: string, opts: { whiteBelow?: number; mode?: HoloWhite } = {}) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = artSrc;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const colour = document.createElement("canvas");
  colour.width = w;
  colour.height = h;
  const cctx = colour.getContext("2d", { willReadFrequently: true })!;
  cctx.drawImage(img, 0, 0);
  const px = cctx.getImageData(0, 0, w, h).data;

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d")!;
  const m = mctx.createImageData(w, h);
  const cut = opts.whiteBelow ?? 0.3;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] / 255;
    const lum = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
    // Soft step: full white ink below the cut, none above cut + 0.1
    const mode = opts.mode ?? "darks";
    const darkW = a * Math.min(1, Math.max(0, (cut + 0.1 - lum) / 0.1));
    // The print file covers the art; border white is set at the print shop with the cut line
    const white = mode === "art" ? a : mode === "darks" || mode === "border-darks" ? darkW : 0;
    const v = Math.round(255 * (1 - white));
    m.data[i] = m.data[i + 1] = m.data[i + 2] = v;
    m.data[i + 3] = 255;
  }
  mctx.putImageData(m, 0, 0);
  const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("toBlob failed"))), "image/png"));
  return { colour: await toBlob(colour), whiteInk: await toBlob(mask) };
}
