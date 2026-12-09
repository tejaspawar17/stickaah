/**
 * Finish recipes, recreated in code from how the reference mockups are built
 * (layer stacks and blend modes), not from their files. Each one runs on the
 * already drawn sticker canvas, after drawSticker.
 */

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
 * Vintage paper. Reference recipe: a shadows layer set to Multiply at 50%
 * and a highlights layer set to Screen at 57%, both pulled from one paper
 * scan, then a warm age tone and darker, worn edges.
 */
export function paperRecipe(canvas: HTMLCanvasElement, paper: HTMLImageElement, tile = 1) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const shape = copyOf(canvas);

  // Split the scan into shadows (darker than average) and highlights (lighter)
  const scan = makeCanvas(w, h);
  const sctx = scan.getContext("2d")!;
  const pat = sctx.createPattern(paper, "repeat")!;
  const k = w / tile / paper.width;
  pat.setTransform(new DOMMatrix().scale(k, k));
  sctx.fillStyle = pat;
  sctx.fillRect(0, 0, w, h);
  const px = sctx.getImageData(0, 0, w, h);
  let sum = 0;
  for (let i = 0; i < px.data.length; i += 16) sum += px.data[i] * 0.3 + px.data[i + 1] * 0.59 + px.data[i + 2] * 0.11;
  const mean = sum / (px.data.length / 16) / 255;
  const shadows = sctx.createImageData(w, h);
  const lights = sctx.createImageData(w, h);
  for (let i = 0; i < px.data.length; i += 4) {
    const L = (px.data[i] * 0.3 + px.data[i + 1] * 0.59 + px.data[i + 2] * 0.11) / 255;
    // Shadows: 1 at average, darker below it. Contrast pushed so fibres show.
    const s = Math.max(0, Math.min(1, 1 - (mean - L) * 3.2)) * 255;
    // Highlights: 0 at average, brighter above it
    const hl = Math.max(0, Math.min(1, (L - mean) * 3.2)) * 255;
    shadows.data[i] = shadows.data[i + 1] = shadows.data[i + 2] = s;
    shadows.data[i + 3] = 255;
    lights.data[i] = lights.data[i + 1] = lights.data[i + 2] = hl;
    lights.data[i + 3] = 255;
  }
  const sh = makeCanvas(w, h);
  sh.getContext("2d")!.putImageData(shadows, 0, 0);
  const li = makeCanvas(w, h);
  li.getContext("2d")!.putImageData(lights, 0, 0);

  ctx.save();
  // Age tone: warm the whole print slightly and flatten the blacks
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#f1e2c2";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "lighten";
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#3a2c1e";
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.5;
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(sh, 0, 0);
  ctx.globalAlpha = 0.57;
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(li, 0, 0);
  ctx.restore();

  // Worn edges: a brown band just inside the outline
  const inner = erode(shape, Math.max(6, w / 160));
  const edge = copyOf(shape);
  const ectx = edge.getContext("2d")!;
  ectx.globalCompositeOperation = "destination-out";
  ectx.filter = `blur(${Math.round(w / 220)}px)`;
  ectx.drawImage(inner, 0, 0);
  ectx.filter = "none";
  ectx.globalCompositeOperation = "source-in";
  ectx.fillStyle = "#8a6a3e";
  ectx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.55;
  ctx.drawImage(edge, 0, 0);
  ctx.restore();

  clipTo(ctx, shape);
}

/**
 * Reduces the art to a few thread colours, like an embroidery machine would.
 * With `stitch`, each thread also gets the light and dark bands of satin
 * stitches running at one angle.
 */
function posterize(c: HTMLCanvasElement, levels = 5, stitch?: { angle: number; period: number }) {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const step = 255 / (levels - 1);
  const rad = ((stitch?.angle ?? 0) * Math.PI) / 180;
  const ca = Math.cos(rad), sa = Math.sin(rad);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      let k = 1;
      if (stitch) {
        // Position across the stitch, 0..1; a rounded thread profile
        const t = (((x * ca + y * sa) / stitch.period) % 1 + 1) % 1;
        k = 0.72 + 0.42 * Math.sin(t * Math.PI);
      }
      for (let ch = 0; ch < 3; ch++) {
        const v = Math.round(img.data[i + ch] / step) * step;
        img.data[i + ch] = Math.min(255, v * k);
      }
      img.data[i + 3] = img.data[i + 3] > 128 ? 255 : 0;
    }
  }
  ctx.putImageData(img, 0, 0);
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

  // 2. Art as thread: posterised into thread colours, with satin stitch shading
  const base = artLayer(canvas, layout, art);
  posterize(base, 5, { angle: -38, period: Math.max(3, u * 2.2) });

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
