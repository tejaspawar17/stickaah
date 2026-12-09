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

function clipTo(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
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
 * Fabric patch: the art stitched onto a white die-cut patch. Recreated from
 * the embroidered patch mockup's stack:
 *   art with a drop shadow (Multiply 15%, noise)  - stitches sit raised
 *   inner bevel on the art (soft, altitude 30)     - thread rounds over the edge
 *   knit stitch relief + thread noise              - the fabric itself
 */
export function embroideryRecipe(
  canvas: HTMLCanvasElement,
  layout: Layout,
  art: HTMLImageElement,
  style: "patch" | "woven" = "patch",
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const u = w / 480; // one sticker unit in pixels

  // 1. Raised stitching: redraw the art with a soft shadow onto the white patch
  const base = artLayer(canvas, layout, art);
  ctx.save();
  ctx.shadowColor = "rgba(30, 20, 10, 0.35)";
  ctx.shadowBlur = u * 2.5;
  ctx.shadowOffsetY = u * 1.2;
  ctx.drawImage(base, 0, 0);
  ctx.restore();

  // 2. Inner bevel on the art: its alpha, softened, lit from the top
  const soft = makeCanvas(w, h);
  const sctx = soft.getContext("2d", { willReadFrequently: true })!;
  sctx.filter = `blur(${Math.max(2, Math.round(u * 2))}px)`;
  sctx.drawImage(base, 0, 0);
  const sa = sctx.getImageData(0, 0, w, h).data;
  const bevelH = new Float32Array(w * h);
  for (let i = 0, j = 0; j < bevelH.length; i += 4, j++) bevelH[j] = sa[i + 3] / 255;
  const bevel = relief(bevelH, w, h, { strength: 6, angle: 90 });
  const ba = base.getContext("2d")!.getImageData(0, 0, w, h).data;
  // Only inside the art
  for (let i = 3; i < ba.length; i += 4) {
    if (ba[i] < 128) {
      bevel.highlights.data[i - 3] = bevel.highlights.data[i - 2] = bevel.highlights.data[i - 1] = 0;
      bevel.shadows.data[i - 3] = bevel.shadows.data[i - 2] = bevel.shadows.data[i - 1] = 255;
    }
  }
  const img0 = ctx.getImageData(0, 0, w, h);
  composite(img0, [
    { src: bevel.shadows, mode: "multiply", opacity: 0.45 },
    { src: bevel.highlights, mode: "screen", opacity: 0.6 },
  ]);
  ctx.putImageData(img0, 0, 0);

  // 3. The thread itself, over the whole patch:
  //    woven = knit stitches, as in the Stitches Embroidery mockup;
  //    patch = fine diagonal satin threads, as in the embroidered patch mockup.
  //    Shadows Multiply 60%, highlights Screen 45%, noise Overlay 35%.
  const woven = style === "woven";
  const height = woven ? knitHeight(w, h, Math.max(8, Math.round(w / 120))) : satinHeight(w, h, Math.max(2, u * 0.9));
  const { highlights, shadows } = relief(height, w, h, { strength: woven ? 4.5 : 2.6, angle: 110 });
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

/** Height map of satin stitches: long thin threads running at about 40°. */
function satinHeight(w: number, h: number, t: number) {
  const out = new Float32Array(w * h);
  const c = Math.cos(0.7), sn = Math.sin(0.7);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const across = (x * c + y * sn) / t; // position across the threads
      const along = (-x * sn + y * c) / (t * 9); // along them, for breaks
      const k = Math.floor(across);
      const f = across - k;
      const lift = 0.6 + 0.4 * hash(k, Math.floor(along + hash(k, 1) * 3));
      out[y * w + x] = Math.sin(f * Math.PI) * lift;
    }
  }
  return out;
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
