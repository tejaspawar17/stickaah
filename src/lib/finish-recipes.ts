/**
 * Finish recipes, recreated in code from how the reference mockups are built
 * (layer stacks and blend modes), not from their files. Each one runs on the
 * already drawn sticker canvas, after drawSticker.
 */

import { composite, relief, tiledHeight, type Layer } from "./layer-engine";

type Rect = { x: number; y: number; w: number; h: number };
type Layout = { pad: number; scale: number; artRect?: Rect };

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function copyOf(canvas: HTMLCanvasElement) {
  const c = makeCanvas(canvas.width, canvas.height);
  c.getContext("2d")!.drawImage(canvas, 0, 0);
  return c;
}

/** The art alone, at the same place and size as on the sticker canvas. */
function artLayer(canvas: HTMLCanvasElement, layout: Layout, art: HTMLImageElement) {
  const c = makeCanvas(canvas.width, canvas.height);
  const r = layout.artRect;
  if (!r) return c;
  const ctx = c.getContext("2d")!;
  ctx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
  ctx.drawImage(art, r.x, r.y, r.w, r.h);
  return c;
}

/** Shrinks a shape's alpha by `r` pixels (stamping shifted copies with destination-in). */
function erode(shape: HTMLCanvasElement, r: number, steps = 32) {
  const c = copyOf(shape);
  const ctx = c.getContext("2d")!;
  ctx.globalCompositeOperation = "destination-in";
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(shape, Math.cos(a) * r, Math.sin(a) * r);
  }
  return c;
}

function clipTo(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

/** Repeating diagonal lines, used for satin stitches and the merrow edge twist. */
function stripes(w: number, h: number, angle: number, period: number, light: string, dark: string) {
  const tile = makeCanvas(period, period);
  const t = tile.getContext("2d")!;
  const g = t.createLinearGradient(0, 0, period, 0);
  g.addColorStop(0, dark);
  g.addColorStop(0.45, light);
  g.addColorStop(0.6, light);
  g.addColorStop(1, dark);
  t.fillStyle = g;
  t.fillRect(0, 0, period, period);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d")!;
  const pat = ctx.createPattern(tile, "repeat")!;
  pat.setTransform(new DOMMatrix().rotate(angle));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  return c;
}

/**
 * Vintage paper, as the Paper Texture mockup stacks it:
 *   Paper Tone  Multiply 100%  (a warm off-white)
 *   Shadows     Multiply 50%   (the fibres lit from the top left, dark side)
 *   Highlights  Screen 57%     (the same fibres, light side)
 * Fibres come from a paper scan used as a height map, so the art keeps its
 * colour and only picks up a fine embossed grain, like the Photoshop render.
 */
export function paperRecipe(
  canvas: HTMLCanvasElement,
  paper: HTMLImageElement,
  opts: { tone?: string; shadows?: number; highlights?: number; grain?: number } = {},
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const height = tiledHeight(paper, w, h, (w / paper.width) * 0.9);
  const { highlights, shadows } = relief(height, w, h, { strength: opts.grain ?? 9 });
  const base = ctx.getImageData(0, 0, w, h);
  composite(base, [
    { src: opts.tone ?? "#ece8de", mode: "multiply", opacity: 1 },
    { src: shadows, mode: "multiply", opacity: opts.shadows ?? 0.5 },
    { src: highlights, mode: "screen", opacity: opts.highlights ?? 0.57 },
  ]);
  ctx.putImageData(base, 0, 0);
}

/**
 * Embroidered patch. Layers, bottom to top: twill backing in the border,
 * the art reduced to thread colours and filled with satin stitches, a raised
 * shadow where the stitching sits on the backing, and a twisted merrow edge
 * around the outline.
 */
export function embroideryRecipe(
  canvas: HTMLCanvasElement,
  layout: Layout,
  art: HTMLImageElement,
  twill: HTMLImageElement | null,
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const shape = copyOf(canvas);
  const u = w / 480; // one sticker unit in pixels

  // 1. Backing: twill fabric over the whole patch
  ctx.save();
  ctx.fillStyle = "#efe9dc";
  ctx.globalCompositeOperation = "source-in";
  ctx.fillRect(0, 0, w, h);
  if (twill) {
    ctx.globalCompositeOperation = "luminosity";
    ctx.globalAlpha = 0.35;
    const pat = ctx.createPattern(twill, "repeat")!;
    const k = (w / 2.2) / twill.width;
    pat.setTransform(new DOMMatrix().scale(k, k));
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // 2. Art as thread. Like the Stitches Embroidery mockup, colours stay as
  // they are and the knit relief (step 4) gives them the stitched look.
  const base = artLayer(canvas, layout, art);

  // Outline stitch: a dark running stitch where the art meets the backing
  const outline = copyOf(base);
  const octx = outline.getContext("2d")!;
  octx.globalCompositeOperation = "destination-out";
  octx.drawImage(erode(base, Math.max(2, u * 1.6), 24), 0, 0);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = "rgba(40, 24, 8, 0.75)";
  octx.fillRect(0, 0, w, h);
  const bctx = base.getContext("2d")!;
  bctx.drawImage(outline, 0, 0);

  // Raised: a soft shadow under the stitched area
  ctx.save();
  ctx.shadowColor = "rgba(40, 30, 10, 0.55)";
  ctx.shadowBlur = u * 3;
  ctx.shadowOffsetY = u * 1.2;
  ctx.drawImage(base, 0, 0);
  ctx.restore();

  // 3. Merrow edge: a twisted thread band around the outline
  const edgeW = Math.max(10, u * 9);
  const inner = erode(shape, edgeW);
  const band = copyOf(shape);
  const bandCtx = band.getContext("2d")!;
  bandCtx.globalCompositeOperation = "destination-out";
  bandCtx.drawImage(inner, 0, 0);
  bandCtx.globalCompositeOperation = "source-in";
  bandCtx.fillStyle = "#1f2a55";
  bandCtx.fillRect(0, 0, w, h);
  const bandMask = copyOf(band);
  bandCtx.globalCompositeOperation = "overlay";
  bandCtx.drawImage(stripes(w, h, 62, Math.max(4, Math.round(u * 3)), "#ffffff", "#000000"), 0, 0);
  // Overlay paints into transparent pixels too: trim back to the band
  bandCtx.globalCompositeOperation = "destination-in";
  bandCtx.drawImage(bandMask, 0, 0);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = u * 2;
  ctx.drawImage(band, 0, 0);
  ctx.restore();
  clipTo(ctx, shape);

  // 4. Knit stitches over the whole patch, as the mockup stacks them:
  //    stitch shadows Multiply 60%, stitch highlights Screen 45%,
  //    thread noise Overlay 35% (the mockup's Noise layer).
  const p = Math.max(8, Math.round(w / 120));
  const height = knitHeight(w, h, p);
  const { highlights, shadows } = relief(height, w, h, { strength: 4.5, angle: 110 });
  const noise = new ImageData(w, h);
  for (let i = 0; i < noise.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 120;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
    noise.data[i + 3] = 255;
  }
  const img = ctx.getImageData(0, 0, w, h);
  composite(img, [
    { src: shadows, mode: "multiply", opacity: 0.6 },
    { src: highlights, mode: "screen", opacity: 0.45 },
    { src: noise, mode: "overlay", opacity: 0.35 },
  ]);
  ctx.putImageData(img, 0, 0);
}

/**
 * Height map of knitted stitches: columns of "V"s, each V two slanted
 * rounded loops, like the stitched mockup's fabric.
 */
function hash(a: number, b: number) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function knitHeight(w: number, h: number, p: number) {
  const out = new Float32Array(w * h);
  const rowH = p * 1.25;
  const c = Math.cos(0.55), sn = Math.sin(0.55);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = Math.floor(x / p), row = Math.floor(y / rowH);
      // Each loop is a little different: size and a small shift
      const r1 = hash(col, row), r2 = hash(row + 7, col + 3);
      const u = (x % p) / p - 0.5 + (r1 - 0.5) * 0.08;
      const v = (y % rowH) / rowH - 0.5 + (r2 - 0.5) * 0.1;
      // Left loop leans one way, right loop the other
      const side = u < 0 ? -1 : 1;
      const lx = u - side * 0.25;
      const rx = lx * c - v * sn * side;
      const ry = lx * sn * side + v * c;
      const d = (rx * rx) / 0.04 + (ry * ry) / 0.2;
      const bump = Math.max(0, 1 - d);
      out[y * w + x] = bump * bump * (0.65 + 0.35 * r1) + r2 * 0.05;
    }
  }
  return out;
}

/**
 * Postage stamp. Printed ink is never clean: a fine halftone in the colour
 * field, ink faded by age, and a cancellation postmark (rings, date and wavy
 * lines) stamped across one corner in dark ink.
 */
export function stampRecipe(canvas: HTMLCanvasElement, layout: Layout) {
  const ctx = canvas.getContext("2d")!;
  const { pad, scale } = layout;
  const shape = copyOf(canvas);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);

  // Halftone over the printed field
  const fx = 32, fy = 32, fw = 336, fh = 290;
  const dot = makeCanvas(8, 8);
  const d = dot.getContext("2d")!;
  d.fillStyle = "rgba(0,0,0,0.55)";
  d.beginPath();
  d.arc(4, 4, 1.6, 0, Math.PI * 2);
  d.arc(0, 0, 1.6, 0, Math.PI * 2);
  d.arc(8, 0, 1.6, 0, Math.PI * 2);
  d.arc(0, 8, 1.6, 0, Math.PI * 2);
  d.arc(8, 8, 1.6, 0, Math.PI * 2);
  d.fill();
  const pat = ctx.createPattern(dot, "repeat")!;
  pat.setTransform(new DOMMatrix().scale(0.45).rotate(15));
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = pat;
  ctx.fillRect(fx, fy, fw, fh);

  // Faded ink: lift the darks and warm everything a little
  ctx.globalAlpha = 0.22;
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = "#e8d9b8";
  ctx.fillRect(0, 0, 400, 354);

  // Cancellation postmark, top right
  ctx.globalAlpha = 0.62;
  ctx.globalCompositeOperation = "multiply";
  ctx.strokeStyle = "#1d1a2a";
  ctx.fillStyle = "#1d1a2a";
  ctx.translate(318, 92);
  ctx.rotate(-0.21);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 41, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "700 12px ui-monospace, monospace";
  ctx.fillText("STICKAAH", 0, -10);
  ctx.font = "700 15px ui-monospace, monospace";
  ctx.fillText("09 DEC", 0, 8);
  ctx.font = "700 11px ui-monospace, monospace";
  ctx.fillText("2026", 0, 23);
  // Wavy cancel lines running left from the ring
  ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    for (let x = -60; x >= -230; x -= 2) {
      const y = i * 11 + Math.sin(x / 9) * 3.2;
      if (x === -60) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Ink only lands on the stamp
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  clipTo(ctx, shape);
}

/**
 * Crumpled vinyl, as crumpled-sticker mockups stack it (after the art is
 * displaced by the crease map):
 *   Crease shadows     Multiply 60%
 *   Crease highlights  Screen 30%
 *   Crease photo       Soft Light 50%  (true Photoshop soft light)
 */
export function crumpledRecipe(
  canvas: HTMLCanvasElement,
  creases: HTMLImageElement,
  photo: HTMLImageElement | null,
  opts: { shadows?: number; highlights?: number; softLight?: number } = {},
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Bigger, softer folds, like the vinyl sticker mockup
  const k = (w / creases.width) * 1.6;
  const height = tiledHeight(creases, w, h, k);
  const { highlights, shadows } = relief(height, w, h, { strength: 10 });
  const layers: Layer[] = [
    { src: shadows, mode: "multiply", opacity: opts.shadows ?? 0.6 },
    { src: highlights, mode: "screen", opacity: opts.highlights ?? 0.3 },
  ];
  if (photo) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const pctx = c.getContext("2d", { willReadFrequently: true })!;
    const pat = pctx.createPattern(photo, "repeat")!;
    pat.setTransform(new DOMMatrix().scale(w / photo.width, w / photo.width));
    pctx.fillStyle = pat;
    pctx.fillRect(0, 0, w, h);
    // Centre the photo on mid grey (a high pass), so it adds creases
    // without lifting the whole sticker
    const img = pctx.getImageData(0, 0, w, h);
    let sum = 0;
    for (let i = 0; i < img.data.length; i += 4) sum += img.data[i];
    const shift = 128 - sum / (img.data.length / 4);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.min(255, Math.max(0, img.data[i] * 0.3 + img.data[i + 1] * 0.59 + img.data[i + 2] * 0.11 + shift));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    }
    layers.push({ src: img, mode: "soft-light", opacity: opts.softLight ?? 0.5 });
  }
  // The mockup's Noise layer: fine print grain, Soft Light 30%
  const noise = new ImageData(w, h);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = 128 + (Math.random() - 0.5) * 140;
    noise.data[i + 3] = 255;
  }
  layers.push({ src: noise, mode: "soft-light", opacity: 0.3 });
  const base = ctx.getImageData(0, 0, w, h);
  composite(base, layers);
  ctx.putImageData(base, 0, 0);
}
