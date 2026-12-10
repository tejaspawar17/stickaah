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
