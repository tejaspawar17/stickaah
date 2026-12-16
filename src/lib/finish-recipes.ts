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
 * Crumpled vinyl paper, matched to Tejas's vinyl paper mockup render
 * (10 Dec). The art is first displaced by the crease height map, then:
 *   Fold shading   Soft Light 100%  (big lit and shaded facets)
 *   Fold shadows   Multiply 40%     (the dark side of each fold)
 *   Grain          Soft Light 30%   (the mockup's Noise layer)
 * The shading map is baked from a CC0 scan (TextureCan Paper 0004) lit from
 * the top left; mid grey means "flat". One tile spans the sticker, so the
 * folds come out as big as the mockup's.
 */
export function crumpledRecipe(
  canvas: HTMLCanvasElement,
  shade: HTMLImageElement,
  opts: { softLight?: number; shadows?: number; grain?: number } = {},
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const sctx = c.getContext("2d", { willReadFrequently: true })!;
  const pat = sctx.createPattern(shade, "repeat")!;
  pat.setTransform(new DOMMatrix().scale(w / shade.width, w / shade.width));
  sctx.fillStyle = pat;
  sctx.fillRect(0, 0, w, h);
  const fold = sctx.getImageData(0, 0, w, h);
  // Dark half only, stretched to full range, for the Multiply layer
  const shadows = new ImageData(w, h);
  for (let i = 0; i < fold.data.length; i += 4) {
    const v = fold.data[i];
    const sv = v >= 128 ? 255 : 255 - (128 - v) * 2;
    shadows.data[i] = shadows.data[i + 1] = shadows.data[i + 2] = sv;
    shadows.data[i + 3] = 255;
  }
  const noise = new ImageData(w, h);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = 128 + (Math.random() - 0.5) * 140;
    noise.data[i + 3] = 255;
  }
  const layers: Layer[] = [
    { src: fold, mode: "soft-light", opacity: opts.softLight ?? 1 },
    { src: shadows, mode: "multiply", opacity: opts.shadows ?? 0.4 },
    { src: noise, mode: "soft-light", opacity: opts.grain ?? 0.3 },
  ];
  const base = ctx.getImageData(0, 0, w, h);
  composite(base, layers);
  ctx.putImageData(base, 0, 0);
}

/**
 * Comic / old newspaper print, matched to Tejas's retro comic render (10 Dec).
 * Rebuilt from scratch (the Pixelbuddha pack can't ship):
 *   - the art becomes one black ink, screened as 45° halftone dots, about
 *     100 dots across the art; dark tones merge into black with white holes
 *   - each dot is speckled, like ink on rough newsprint
 *   - ink edges are ragged
 *   - worn spots where the ink has peeled to grey, plus scratches
 *   - the paper and the die-cut border show fibres (our own tile)
 */
export function comicRecipe(
  canvas: HTMLCanvasElement,
  layout: Layout,
  art: HTMLImageElement | null,
  fibre: HTMLImageElement,
  wear: HTMLImageElement,
  opts: { dotsAcross?: number; ink?: string; paper?: string } = {},
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const base = ctx.getImageData(0, 0, w, h);
  const px = base.data;

  // Where the art is (vs the white border)
  const artA = new Float32Array(w * h);
  const r = layout.artRect;
  if (art && r) {
    const c = makeCanvas(w, h);
    const actx = c.getContext("2d", { willReadFrequently: true })!;
    actx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
    actx.drawImage(art, r.x, r.y, r.w, r.h);
    const d = actx.getImageData(0, 0, w, h).data;
    for (let i = 0, j = 0; j < artA.length; i += 4, j++) artA[j] = d[i + 3] / 255;
  } else {
    for (let j = 0; j < artA.length; j++) artA[j] = px[j * 4 + 3] / 255;
  }

  const tiled = (img: HTMLImageElement) => {
    const c = makeCanvas(w, h);
    const tctx = c.getContext("2d", { willReadFrequently: true })!;
    const pat = tctx.createPattern(img, "repeat")!;
    tctx.fillStyle = pat;
    tctx.fillRect(0, 0, w, h);
    return tctx.getImageData(0, 0, w, h).data;
  };
  const fib = tiled(fibre);
  const wr = tiled(wear);

  const artW = r ? r.w * layout.scale : w * 0.8;
  const pitch = artW / (opts.dotsAcross ?? 100);
  const k = (2 * Math.PI) / pitch;
  const c45 = Math.SQRT1_2;
  const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [ir, ig, ib] = hex(opts.ink ?? "#161616");
  // Aged newsprint (Tejas, 10 Dec: "change the paper"): warm cream, yellowed unevenly
  const [pr, pg, pb] = hex(opts.paper ?? "#e9dcbf");
  const worn = [192, 180, 154];

  for (let y = 0, j = 0; y < h; y++) {
    for (let x = 0; x < w; x++, j++) {
      const i = j * 4;
      if (px[i + 3] === 0) continue;
      const f = 1 - (1 - fib[i] / 255) * 0.7;
      const age = 0.96 + 0.04 * Math.sin(x * 0.011 + Math.sin(y * 0.007) * 2) * Math.sin(y * 0.013 - x * 0.004);
      const rnd = Math.random();
      // Ragged ink edge
      const inArt = artA[j] + (rnd - 0.5) * 0.7 > 0.5;
      let ink = 0;
      if (inArt) {
        const lum = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
        ink = 1 - lum * lum * lum * lum;
      }
      let R = pr * f * age, G = pg * f * age, B = pb * f * (age * age);
      if (ink > 0.02) {
        const u = (x * c45 + y * c45) * k;
        const v = (y * c45 - x * c45) * k;
        const t = (Math.cos(u) + Math.cos(v)) * 0.25 + 0.5 + (Math.random() - 0.5) * 0.45;
        if (t > 1 - ink) {
          const peeled = wr[i] > 128;
          const scratch = wr[i + 1] > 128;
          if (scratch) {
            // ink scraped off: paper shows
          } else if (peeled) {
            R = worn[0] * (0.85 + f * 0.15); G = worn[1] * (0.85 + f * 0.15); B = worn[2] * (0.85 + f * 0.15);
          } else {
            R = ir; G = ig; B = ib;
          }
        }
      }
      px[i] = R; px[i + 1] = G; px[i + 2] = B;
    }
  }
  ctx.putImageData(base, 0, 0);
}

/**
 * Glossy print grain (Tejas's ref, 13 Dec): the ink is printed with a visible
 * fine grain, and dark inks get stippled, speckled edges. This is the print's
 * own colour, not light or shadow. The white border stays clean.
 */
export function glossyGrain(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data, n = w * h;
  let s = 99991;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // darkness and its blurred spread (how far dark ink "sprays" past its edge)
  const dark = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const L = (0.2126 * d[j * 4] + 0.7152 * d[j * 4 + 1] + 0.0722 * d[j * 4 + 2]) / 255;
    dark[j] = d[j * 4 + 3] > 128 ? Math.max(0, Math.min(1, (0.45 - L) / 0.3)) : 0;
  }
  const r = Math.max(2, Math.round(w / 260));
  const tmp = new Float32Array(n), spread = new Float32Array(n);
  for (let y = 0; y < h; y++) { let acc = 0; for (let x = -r; x < w; x++) { if (x + r < w) acc += dark[y * w + x + r]; if (x - r - 1 >= 0) acc -= dark[y * w + x - r - 1]; if (x >= 0) tmp[y * w + x] = acc / (2 * r + 1); } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y < h; y++) { if (y + r < h) acc += tmp[(y + r) * w + x]; if (y - r - 1 >= 0) acc -= tmp[(y - r - 1) * w + x]; if (y >= 0) spread[y * w + x] = acc / (2 * r + 1); } }
  for (let j = 0; j < n; j++) {
    if (d[j * 4 + 3] < 128) continue;
    const i = j * 4;
    const L = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
    if (L > 0.93 && sat < 18) continue; // the white border / white ink stays clean
    // stippled edge: near dark ink, pixels randomly become ink or stay clear
    const e = spread[j];
    if (e > 0.04 && e < 0.96) {
      const k = rnd();
      if (k < e * 0.9 && dark[j] < 0.5) { const t = 0.75 * e; d[i] *= 1 - t; d[i + 1] *= 1 - t; d[i + 2] *= 1 - t; }
      else if (k > 0.55 + e * 0.5 && dark[j] > 0.5) { const t = 0.35; d[i] += (255 - d[i]) * t; d[i + 1] += (255 - d[i + 1]) * t; d[i + 2] += (255 - d[i + 2]) * t; }
    }
    // fine print grain everywhere on the ink
    const g = (rnd() - 0.5) * 0.22; // shared grain + a little per-ink colour noise
    for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, d[i + c] * (1 + g + (rnd() - 0.5) * 0.08) + (rnd() - 0.5) * 10));
  }
  ctx.putImageData(img, 0, 0);
}
