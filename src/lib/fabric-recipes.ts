/**
 * Fabric finishes, matched to Tejas's own Photoshop renders of the duck
 * (Duck-square embroidered patch and Duck-Stitches, 9 Dec). Everything is
 * drawn in code: height maps for the threads, lit and blended with the same
 * layer engine as the other finishes.
 */
import { composite, relief, type Layer } from "./layer-engine";
import { strokeStrip, traceLoops } from "./contour";

type Rect = { x: number; y: number; w: number; h: number };
type Layout = { pad: number; scale: number; artRect?: Rect; border?: number };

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

/**
 * A baked Blender map tiled across the canvas (tile = its size in canvas px,
 * turned by `angle` degrees), returned as grey 0..1 values.
 */
function tiledMap(img: HTMLImageElement, w: number, h: number, tile: number, angle = 0) {
  const c = canvasOf(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const pat = ctx.createPattern(img, "repeat")!;
  const k = tile / img.width;
  pat.setTransform(new DOMMatrix().rotate(angle).scale(k, k));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = d[i] / 255;
  return out;
}

/**
 * Splits a lit render into the two layers a mockup uses: shadows (darker than
 * its average, for Multiply) and highlights (lighter, for Screen), each only
 * where `mask` is set.
 */
function splitLight(shade: Float32Array, mask: (j: number) => boolean, w: number, h: number, gain: number) {
  let sum = 0;
  for (let j = 0; j < shade.length; j += 7) sum += shade[j];
  const mean = sum / Math.ceil(shade.length / 7);
  const sh = new ImageData(w, h);
  const hi = new ImageData(w, h);
  for (let j = 0, i = 0; j < shade.length; j++, i += 4) {
    if (!mask(j)) continue;
    const d = (shade[j] - mean) * gain;
    const s = Math.max(0, Math.min(1, 1 + Math.min(0, d))) * 255;
    const l = Math.max(0, Math.min(1, Math.max(0, d))) * 255;
    sh.data[i] = sh.data[i + 1] = sh.data[i + 2] = s;
    sh.data[i + 3] = 255;
    hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = l;
    hi.data[i + 3] = 255;
  }
  return { shadows: sh, highlights: hi };
}

export type FabricMaps = { satin: HTMLImageElement | null; twill: HTMLImageElement | null; outline?: HTMLImageElement | null; outlineShade?: HTMLImageElement | null; fill?: HTMLImageElement | null; fillShade?: HTMLImageElement | null; stitch?: HTMLImageElement | null; stitchShade?: HTMLImageElement | null };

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
 * Embroidered patch, built from stitches made in Substance 3D Sampler's
 * Embroidery filter (Tejas's CMIYGL2 setup): the art in fill stitches, a
 * satin outline column running round the art's edge, and the white die-cut
 * border sewn as one thick satin (merrow) column. The columns are a real
 * stitch strip bent along each outline, like a Photoshop pattern stroke.
 */
export function embroideryRecipe(canvas: HTMLCanvasElement, layout: Layout, art: HTMLImageElement, maps: FabricMaps = { satin: null, twill: null }) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const u = w / 480;
  const inArt = artAlpha(w, h, layout, art);
  const artSoft = artAlpha(w, h, layout, art, Math.max(2, Math.round(u * 1.6)));
  const shape = shapeAlpha(canvas);
  const isArt = (j: number) => shape[j] >= 0.5 && inArt[j] > 0.5;
  const isRim = (j: number) => shape[j] >= 0.5 && inArt[j] <= 0.5;

  const layers: Layer[] = [];
  // Satin columns: the Sampler stitch strip bent along each outline
  const rim = new Float32Array(w * h);
  const rimShade = new Float32Array(w * h).fill(1);
  const edge = new Float32Array(w * h);
  if (maps.outline) {
    const shapeMask = new Uint8Array(w * h);
    const artMask = new Uint8Array(w * h);
    for (let j = 0; j < shapeMask.length; j++) {
      shapeMask[j] = shape[j] >= 0.5 ? 1 : 0;
      artMask[j] = isArt(j) ? 1 : 0;
    }
    // The border's mean width: its area over the outline's length
    const loops = traceLoops(shapeMask, w, h);
    let len = 0, area = 0;
    for (const lp of loops) for (let i = 0; i < lp.length; i += 2) {
      const n = lp.length;
      len += Math.hypot(lp[(i + 2) % n] - lp[i], lp[(i + 3) % n] - lp[i + 1]);
    }
    for (let j = 0; j < shapeMask.length; j++) if (shapeMask[j] && !artMask[j]) area++;
    const rimW = Math.max(6, (area / Math.max(1, len)) * 1.05);
    const draw = (mask: Uint8Array, width: number, into: Float32Array, phase: number, strip = maps.outline!, density = 1) => {
      const c = canvasOf(w, h);
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
      strokeStrip(g, traceLoops(mask, w, h), mask, w, strip, width, phase, density);
      const d = g.getImageData(0, 0, w, h).data;
      for (let i = 0, j = 0; j < into.length; i += 4, j++) into[j] = d[i] / 255;
    };
    // Thread count of the merrow edge: the Blender strip packed 1.8x tighter
    const dens = maps.outlineShade ? 5 : 1; // Tejas 12 Dec: more threads
    // With stitched art, a band of twill backing shows between merrow and art
    const mw = maps.stitch ? rimW * 0.62 : rimW + 2;
    draw(shapeMask, mw, rim, 0, maps.outline!, dens);
    if (maps.outlineShade) draw(shapeMask, mw, rimShade, 0, maps.outlineShade, dens);
    if (maps.outlineShade) {
      // Close the hairline gaps between wraps so nothing dark shows through
      for (const f of [rim, rimShade]) {
        const src = f.slice();
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const j = y * w + x;
          if (!shapeMask[j]) continue;
          let m = src[j];
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m = Math.max(m, src[j + dy * w + dx]);
          f[j] = src[j] * 0.4 + m * 0.6;
        }
      }
    }
    else draw(artMask, Math.max(5, u * 6), edge, 977);
  }

  // Twill backing (Blender yarn) shows wherever the merrow doesn't cover
  const yarn = !!maps.fillShade;
  const fillH = maps.fill ? tiledMap(maps.fill, w, h, yarn ? u * 57 : u * 150, yarn ? 90 : 0) : null;
  // Fill stitches over the art (Blender: staggered short stitches)
  const stH = maps.stitch ? tiledMap(maps.stitch, w, h, u * 47, -14) : null;
  const onBacking = (j: number) => (stH ? !isArt(j) : isArt(j) || isRim(j)) && (isArt(j) || rim[j] < 0.08);
  if (fillH && maps.fillShade) {
    const sh = tiledMap(maps.fillShade, w, h, u * 57, 90);
    const g = new Float32Array(w * h).fill(1);
    for (let j = 0; j < g.length; j++) if (shape[j] >= 0.5 && onBacking(j)) g[j] = sh[j];
    layers.push({ src: greyLayer(g, w, h, 0, 1), mode: "multiply", opacity: stH ? 0.7 : 0.6 });
  } else if (fillH) {
    const g = new Float32Array(w * h).fill(1);
    for (let j = 0; j < g.length; j++) if (isArt(j) || (isRim(j) && rim[j] < 0.08)) g[j] = 0.55 + 0.45 * Math.sqrt(fillH[j]);
    layers.push({ src: greyLayer(g, w, h, 0, 1), mode: "multiply", opacity: 0.35 });
  } else if (maps.satin) {
    const satin = tiledMap(maps.satin, w, h, u * 50, -12);
    const l = splitLight(satin, isArt, w, h, 1.4);
    layers.push({ src: l.shadows, mode: "multiply", opacity: 0.5 }, { src: l.highlights, mode: "screen", opacity: 0.6 });
  }

  // Stitched art: ragged stitch-end edge, thread shading, and a soft shadow
  // on the backing because the stitches stand up off it
  let artIn = (j: number) => isArt(j);
  if (stH && maps.stitchShade) {
    const sh = tiledMap(maps.stitchShade, w, h, u * 47, -14);
    const edgeBlur = artAlpha(w, h, layout, art, Math.max(2, Math.round(u * 1.2)));
    const cut = new Uint8Array(w * h);
    const img0 = ctx.getImageData(0, 0, w, h);
    const paper = [img0.data[0], img0.data[1], img0.data[2]];
    // Paper colour: sample a border pixel
    for (let j = 0; j < shape.length; j++) if (isRim(j) && shape[j] > 0.99) { paper[0] = img0.data[j * 4]; paper[1] = img0.data[j * 4 + 1]; paper[2] = img0.data[j * 4 + 2]; break; }
    for (let j = 0; j < cut.length; j++) {
      if (!isArt(j)) continue;
      const a = edgeBlur[j] + (stH[j] - 0.5) * 0.55;
      if (a < 0.62) {
        cut[j] = 1;
        img0.data[j * 4] = paper[0]; img0.data[j * 4 + 1] = paper[1]; img0.data[j * 4 + 2] = paper[2];
      }
    }
    ctx.putImageData(img0, 0, 0);
    artIn = (j: number) => isArt(j) && !cut[j];
    const g = new Float32Array(w * h).fill(1);
    const hi = new Float32Array(w * h);
    for (let j = 0; j < g.length; j++) if (artIn(j)) {
      // Dark gaps between stitches (from the height), lit thread on top
      const t = Math.min(1, Math.max(0, (stH[j] - 0.06) / 0.3));
      const top = t * t * (3 - 2 * t);
      g[j] = 0.62 + 0.38 * top * (0.75 + 0.25 * Math.min(1, sh[j] * 1.2));
      hi[j] = Math.max(0, sh[j] - 0.6) * 1.8 * top; // thread sheen on the stitch tops
      // Thread realism (Tejas, 12 Dec): tiny points of light where fibres
      // catch the light, and a faint fibre grain along each stitch
      const x = j % w, y = (j - x) / w;
      const gl = hash(x >> 1, y >> 1);
      if (top > 0.7 && sh[j] > 0.78 && gl > 0.9) hi[j] = Math.max(hi[j], 0.3 + (gl - 0.9) * 5 * top);
      g[j] *= 0.96 + 0.04 * hash(x >> 2, y * 3);
    }
    layers.push({ src: greyLayer(g, w, h, 0, 1), mode: "multiply", opacity: 0.85 }, { src: greyLayer(hi, w, h, 0, 1), mode: "screen", opacity: 0.6 });
    // Soft shadow of the raised stitching, down and to the right
    const c = canvasOf(w, h);
    const sg = c.getContext("2d", { willReadFrequently: true })!;
    sg.filter = `blur(${Math.round(u * 2.2)}px)`;
    const am = new ImageData(w, h);
    for (let j = 0; j < cut.length; j++) am.data[j * 4 + 3] = artIn(j) ? 255 : 0;
    const tmp = canvasOf(w, h);
    tmp.getContext("2d")!.putImageData(am, 0, 0);
    sg.drawImage(tmp, u * 0.8, u * 1.4);
    const sd = sg.getImageData(0, 0, w, h).data;
    const shadow = new Float32Array(w * h).fill(1);
    for (let j = 0; j < shadow.length; j++) if (shape[j] >= 0.5 && !artIn(j)) shadow[j] = 1 - (sd[j * 4 + 3] / 255) * 0.45;
    layers.push({ src: greyLayer(shadow, w, h, 0, 1), mode: "multiply", opacity: 1 });
  }

  const height = new Float32Array(w * h);
  const ao = new Float32Array(w * h).fill(1);
  for (let j = 0; j < height.length; j++) {
    if (shape[j] < 0.5) continue;
    if (!artIn(j)) {
      const s = maps.outline ? rim[j] : 0.6;
      height[j] = 0.35 + s * 0.9 + (fillH && s < 0.08 ? fillH[j] * 0.25 : 0);
      ao[j] = maps.outlineShade ? (s > 0.02 ? 0.8 + 0.3 * rimShade[j] : 1) : 0.8 + 0.2 * Math.min(1, s * 1.5);
    } else if (stH) {
      height[j] = 0.75 + artSoft[j] * 0.25 + stH[j] * 0.1;
    } else {
      const s = edge[j];
      height[j] = 0.45 + artSoft[j] * 0.3 + s * 0.8 + (fillH ? fillH[j] * 0.3 * (1 - Math.min(1, s * 2)) : 0);
      if (s > 0.02) ao[j] = 0.55 + 0.45 * Math.min(1, s * 1.3);
    }
  }
  if (stH) {
    // Lighting like a product shot: soft key from the top right, gentle
    // falloff to the bottom left, and a slightly brighter middle
    const key = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x / w, fy = y / h;
      const r = Math.hypot(fx - 0.62, fy - 0.38);
      key[y * w + x] = Math.max(0, Math.min(1, 0.5 + 0.32 * (fx - fy) + 0.2 * (0.45 - r)));
    }
    layers.push({ src: greyLayer(key, w, h, 0, 1), mode: "soft-light", opacity: 0.7 });
  }
  const lit = relief(height, w, h, { strength: 5, angle: 110 });
  layers.push(
    { src: greyLayer(ao, w, h, 0, 1), mode: "multiply", opacity: 0.6 },
    { src: lit.shadows, mode: "multiply", opacity: 0.42 },
    { src: lit.highlights, mode: "screen", opacity: 0.6 },
    { src: noiseLayer(w, h, 70), mode: "overlay", opacity: 0.15 },
  );
  if (stH) layers.push({ src: noiseLayer(w, h, 120), mode: "vivid-light", opacity: 0.3 });
  const img = ctx.getImageData(0, 0, w, h);
  composite(img, layers);
  if (stH) {
    // The PSD's Levels + Hue/Saturation on the thread: richer, brighter colour
    const d = img.data;
    for (let j = 0, i = 0; j < shape.length; j++, i += 4) {
      if (shape[j] < 0.5) continue;
      if (!artIn(j)) {
        // Border thread: light grey (Tejas, 12 Dec)
        // Merrow rope: light grey thread; twill backing patch: pure white
        if (rim[j] > 0.08) {
          const GREY = [222, 227, 234]; // cool grey (Tejas, 12 Dec)
          for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, (d[i + c] / 255) * GREY[c] * 1.08);
        } else {
          // White twill patch like the square patch mockup: fine diagonal
          // ridges (down to the right), each ridge a soft rounded thread
          const x = j % w, y = (j - x) / w;
          const p = u * 2.3;
          const a = (x - y * 1.1) / p + (hash(Math.floor((x + y) / (u * 6)), 17) - 0.5) * 0.15;
          const f = a - Math.floor(a);
          const ridge = Math.sin(Math.PI * f);
          const grain = 0.97 + 0.03 * hash(x >> 1, y);
          const v = (0.8 + 0.2 * Math.pow(ridge, 0.7)) * grain;
          for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, 252 * v);
        }
        continue;
      }
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      for (let c = 0; c < 3; c++) {
        let v = l + (d[i + c] - l) * (1 + 0.9 * (1 - l / 255)); // saturation, more in the gaps so they stay warm, not olive
        v = (v - 12) * (255 / 228);                 // levels: black 12, white 240
        d[i + c] = Math.max(0, Math.min(255, v));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Stitches: the art printed into a woven fabric. A diagonal lattice of
 * soft thread bumps, heavy thread noise (the mockup's Noise on Vivid Light
 * 50%) and an inner shadow where the print meets the cloth.
 */
export function stitchesRecipe(canvas: HTMLCanvasElement, layout: Layout, art: HTMLImageElement, maps: FabricMaps = { satin: null, twill: null }) {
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
  const layers: Layer[] = [];
  if (maps.twill) {
    // Real woven threads from Blender in place of the drawn lattice
    const tw = tiledMap(maps.twill, w, h, u * 31, 30);
    const l = splitLight(tw, (j) => shape[j] >= 0.5, w, h, 2.6);
    for (let j = 0; j < ao.length; j++) ao[j] = 1 - (1 - ao[j]) * 0.35;
    layers.push({ src: l.shadows, mode: "multiply", opacity: 0.85 }, { src: l.highlights, mode: "screen", opacity: 0.55 });
  }
  layers.push(
    { src: greyLayer(ao, w, h, 0.2, 1), mode: "multiply", opacity: 0.6 },
    { src: lit.shadows, mode: "multiply", opacity: maps.twill ? 0.3 : 0.5 },
    { src: lit.highlights, mode: "screen", opacity: maps.twill ? 0.3 : 0.45 },
    { src: noiseLayer(w, h, 110), mode: "vivid-light", opacity: 0.4 },
  );
  const img = ctx.getImageData(0, 0, w, h);
  composite(img, layers);
  ctx.putImageData(img, 0, 0);
}
