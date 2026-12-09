/**
 * Fabric finishes, matched to Tejas's own Photoshop renders of the duck
 * (Duck-square embroidered patch and Duck-Stitches, 9 Dec). Everything is
 * drawn in code: height maps for the threads, lit and blended with the same
 * layer engine as the other finishes.
 */
import { composite, relief } from "./layer-engine";

type Rect = { x: number; y: number; w: number; h: number };
type Layout = { pad: number; scale: number; artRect?: Rect };

function hash(a: number, b: number) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** The art's alpha (0..1) at its place on the sticker canvas, optionally blurred. */
function artAlpha(w: number, h: number, layout: Layout, art: HTMLImageElement, blur = 0) {
  const c = canvasOf(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const r = layout.artRect;
  const out = new Float32Array(w * h);
  if (!r) return out;
  if (blur) ctx.filter = `blur(${blur}px)`;
  ctx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
  ctx.drawImage(art, r.x, r.y, r.w, r.h);
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = d[i + 3] / 255;
  return out;
}

/** The whole sticker's alpha (art + border), optionally blurred. */
function shapeAlpha(canvas: HTMLCanvasElement, blur = 0) {
  const { width: w, height: h } = canvas;
  const c = canvasOf(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  if (blur) ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(canvas, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = d[i + 3] / 255;
  return out;
}

function noiseLayer(w: number, h: number, amount: number) {
  const n = new ImageData(w, h);
  for (let i = 0; i < n.data.length; i += 4) {
    n.data[i] = n.data[i + 1] = n.data[i + 2] = 128 + (Math.random() - 0.5) * amount;
    n.data[i + 3] = 255;
  }
  return n;
}

/** A grey layer from a 0..1 field, mapped to lo..hi. */
function greyLayer(f: Float32Array, w: number, h: number, lo: number, hi: number) {
  const img = new ImageData(w, h);
  for (let j = 0, i = 0; j < f.length; j++, i += 4) {
    const v = (lo + (hi - lo) * Math.min(1, Math.max(0, f[j]))) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  return img;
}

/**
 * Satin fill like a real embroidery machine: short "rice grain" stitches in
 * staggered rows, each a rounded bundle of fibres, with dark gaps between.
 */
function satinGrains(x: number, y: number, len: number, rowH: number) {
  // Rows tilt a little, like the reference
  const tx = x * 0.985 + y * 0.17;
  const ty = -x * 0.17 + y * 0.985;
  const row = Math.floor(ty / rowH);
  const off = hash(row, 3) * len;
  const fx = tx + off;
  const cell = Math.floor(fx / len);
  const L = len * (0.8 + 0.4 * hash(cell, row));
  const u = (fx - cell * len) / L - 0.5;
  const v = (ty - row * rowH) / rowH - 0.5;
  const d = 1 - (u * u) / 0.27 - (v * v) / 0.24;
  if (d <= 0) return 0;
  // Fibres along the stitch
  const fibre = 0.7 + 0.3 * hash(row * 31 + cell, Math.floor((ty * 4) / rowH) + Math.floor(fx / 2));
  return Math.sqrt(d) * fibre;
}

/** Diagonal twill ribs, for the patch backing. */
function twill(x: number, y: number, p: number) {
  const a = (x + y) / p;
  const k = Math.floor(a);
  const f = a - k;
  const fibre = 0.85 + 0.15 * hash(k, Math.floor((x - y) / (p * 0.6)));
  return Math.sin(f * Math.PI) * fibre;
}

/**
 * Embroidered patch: the art in satin stitches, raised over a white twill
 * patch, with a rounded merrow rim around the die-cut edge.
 */
export function embroideryRecipe(canvas: HTMLCanvasElement, layout: Layout, art: HTMLImageElement) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const u = w / 480;
  const inArt = artAlpha(w, h, layout, art);
  const artSoft = artAlpha(w, h, layout, art, Math.max(2, Math.round(u * 1.6)));
  const rimW = Math.max(6, Math.round(u * 4.5));
  const shapeSoft = shapeAlpha(canvas, rimW);
  const shape = shapeAlpha(canvas);

  const len = Math.max(12, u * 10);
  const rowH = Math.max(5, u * 3.6);
  const height = new Float32Array(w * h);
  const ao = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (shape[j] < 0.5) continue;
      if (inArt[j] > 0.5) {
        const g = satinGrains(x, y, len, rowH);
        height[j] = 0.6 + artSoft[j] * 0.8 + g * 0.5;
        ao[j] = 0.45 + 0.55 * g;
      } else if (shapeSoft[j] < 0.97) {
        // Merrow rim: rounded across the edge, threads wrap over it
        const t = Math.min(1, Math.max(0, (shapeSoft[j] - 0.5) / 0.47));
        const gx = shapeSoft[j + 1] - shapeSoft[j - 1];
        const gy = shapeSoft[j + w] - shapeSoft[j - w];
        const along = (x * -gy + y * gx) / (Math.hypot(gx, gy) + 1e-6);
        const thread = 0.75 + 0.25 * Math.sin((along / Math.max(2, u * 1.1)) * Math.PI);
        height[j] = Math.sin(t * Math.PI) * 0.9 * thread + 0.3;
        ao[j] = 0.7 + 0.3 * thread * Math.sin(t * Math.PI);
      } else {
        const tw = twill(x, y, Math.max(4, u * 2.6));
        height[j] = 0.3 + tw * 0.12;
        ao[j] = 0.72 + 0.28 * tw;
      }
    }
  }
  const lit = relief(height, w, h, { strength: 5, angle: 100 });
  const img = ctx.getImageData(0, 0, w, h);
  composite(img, [
    { src: greyLayer(ao, w, h, 0.45, 1), mode: "multiply", opacity: 0.55 },
    { src: lit.shadows, mode: "multiply", opacity: 0.45 },
    { src: lit.highlights, mode: "screen", opacity: 0.7 },
    { src: noiseLayer(w, h, 90), mode: "overlay", opacity: 0.25 },
  ]);
  ctx.putImageData(img, 0, 0);
}

/**
 * Stitches: the art printed into a woven fabric. A diagonal lattice of
 * soft thread bumps, heavy thread noise (the mockup's Noise on Vivid Light
 * 50%) and an inner shadow where the print meets the cloth.
 */
export function stitchesRecipe(canvas: HTMLCanvasElement, layout: Layout, art: HTMLImageElement) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const u = w / 480;
  const inArt = artAlpha(w, h, layout, art);
  const artSoft = artAlpha(w, h, layout, art, Math.max(3, Math.round(u * 3)));
  const shape = shapeAlpha(canvas);
  const p = Math.max(4, u * 2.6);
  const c = Math.cos(0.5), s = Math.sin(0.5);
  const height = new Float32Array(w * h);
  const ao = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (shape[j] < 0.5) continue;
      // Lattice turned ~30°, every other row shifted half a cell
      const tx = (x * c + y * s) / p;
      const ty = (-x * s + y * c) / p;
      const row = Math.floor(ty);
      const fx = tx + (row % 2) * 0.5;
      const du = fx - Math.floor(fx) - 0.5;
      const dv = ty - row - 0.5;
      const bump = Math.exp(-(du * du + dv * dv) / 0.07) * (0.75 + 0.25 * hash(Math.floor(fx), row));
      // The print sits slightly raised, rounded at its edge
      height[j] = bump * 0.6 + artSoft[j] * 1.2;
      // Inner shadow just inside the print's edge
      // (the mockup's Inner Shadow, Multiply 100%, a dark line around the print)
      const edge = inArt[j] > 0.5 ? 1 - Math.min(1, (artSoft[j] - 0.5) * 3) : 0;
      ao[j] = (0.55 + 0.45 * bump) * (1 - edge * 0.8);
    }
  }
  const lit = relief(height, w, h, { strength: 4, angle: 110 });
  const img = ctx.getImageData(0, 0, w, h);
  composite(img, [
    { src: greyLayer(ao, w, h, 0.2, 1), mode: "multiply", opacity: 0.6 },
    { src: lit.shadows, mode: "multiply", opacity: 0.5 },
    { src: lit.highlights, mode: "screen", opacity: 0.45 },
    { src: noiseLayer(w, h, 110), mode: "vivid-light", opacity: 0.5 },
  ]);
  ctx.putImageData(img, 0, 0);
}
