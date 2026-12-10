/**
 * Print files for holographic vinyl (Tejas, 10 Dec). Print shops print
 * see-through CMYK straight onto the holo film, plus an optional white ink
 * layer under anything that should look solid instead of shiny. They ask for:
 *   1. the colour artwork, transparent where only the film should show
 *   2. a white-ink mask: black = print white ink here (a spot channel)
 * The default mask puts white under the darkest inks (eyes, outlines), so
 * they stay crisp, and leaves the rest holographic, like the on-screen look.
 */
export async function holoPrintFiles(artSrc: string, opts: { whiteBelow?: number } = {}) {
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
    const white = a * Math.min(1, Math.max(0, (cut + 0.1 - lum) / 0.1));
    const v = Math.round(255 * (1 - white));
    m.data[i] = m.data[i + 1] = m.data[i + 2] = v;
    m.data[i + 3] = 255;
  }
  mctx.putImageData(m, 0, 0);
  const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error("toBlob failed"))), "image/png"));
  return { colour: await toBlob(colour), whiteInk: await toBlob(mask) };
}
