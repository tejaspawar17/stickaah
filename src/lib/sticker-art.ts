/**
 * The sample sticker, drawn with Canvas 2D so the same art feeds both the
 * flat Artwork window and the 3D texture.
 */
import { dieCutOutline, outlinePath, type Pt } from "./die-cut";

export const STICKER_W = 400;
export const STICKER_H = 354;
/** Sample art: Tejas's duck, cut out of its blue background. */
export const SAMPLE_ART_SRC = "/samples/duck.png";
export const BLOB_PATH =
  "M60 150 C40 80 120 30 200 45 C250 20 330 40 350 100 C390 130 385 210 340 240 C320 300 230 320 170 300 C100 320 30 280 40 220 C20 200 30 170 60 150 Z";
const STAR_PATH =
  "M300 70 l14 30 32 4 -24 22 7 32 -29 -16 -29 16 7 -32 -24 -22 32 -4 z";

function cssVar(name: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** Pixels of white border in sticker units for a border width in mm. */
/** Cut outline from the last die-cut sticker drawn (sticker units). */
export let lastCutLoops: Pt[][] = [];

export const borderUnits = (mm: number) => mm * 2.4;

export function drawSticker(
  canvas: HTMLCanvasElement,
  {
    borderMm,
    scale = 4,
    stamp = false,
    art = null,
    smoothing = 60,
  }: { borderMm: number; scale?: number; stamp?: boolean; art?: HTMLImageElement | null; smoothing?: number },
) {
  const pad = 40;
  canvas.width = (STICKER_W + pad * 2) * scale;
  canvas.height = (STICKER_H + pad * 2) * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
  ctx.clearRect(-pad, -pad, STICKER_W + pad * 2, STICKER_H + pad * 2);

  const paper = cssVar("--sticker-paper", "#fbf7ec");
  const blob = new Path2D(BLOB_PATH);

  if (stamp) {
    // Perforated stamp: paper rectangle with half-circle bites along every edge
    const x0 = 10, y0 = 10, x1 = STICKER_W - 10, y1 = STICKER_H - 10, r = 7, step = 22;
    ctx.fillStyle = paper;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    for (let x = x0; x <= x1; x += step) {
      ctx.moveTo(x + r, y0); ctx.arc(x, y0, r, 0, Math.PI * 2);
      ctx.moveTo(x + r, y1); ctx.arc(x, y1, r, 0, Math.PI * 2);
    }
    for (let y = y0; y <= y1; y += step) {
      ctx.moveTo(x0 + r, y); ctx.arc(x0, y, r, 0, Math.PI * 2);
      ctx.moveTo(x1 + r, y); ctx.arc(x1, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 22, y0 + 22, x1 - x0 - 44, y1 - y0 - 44);
    ctx.clip();
    ctx.fillStyle = art ? cssVar("--sticker-cobalt", "#2f5bff") : cssVar("--sticker-lime", "#d4ff3a");
    ctx.fillRect(0, 0, STICKER_W, STICKER_H);
    if (art) {
      const iw = x1 - x0 - 72, ih = y1 - y0 - 72;
      const k = Math.min(iw / art.width, ih / art.height);
      const w = art.width * k, h = art.height * k;
      ctx.drawImage(art, (STICKER_W - w) / 2, (STICKER_H - h) / 2, w, h);
    }
    ctx.restore();
    if (!art) drawArtwork(ctx, paper, false);
    return { pad, scale };
  }

  if (art) {
    const artRect = drawDieCut(ctx, art, paper, borderUnits(borderMm), scale, smoothing / 100);
    return { pad, scale, artRect, border: borderUnits(borderMm), cut: artRect.loops };
  }

  // Die-cut white border
  ctx.lineJoin = "round";
  ctx.strokeStyle = paper;
  ctx.fillStyle = paper;
  ctx.lineWidth = borderUnits(borderMm) * 2;
  ctx.stroke(blob);
  ctx.fill(blob);

  // Art
  ctx.fillStyle = cssVar("--sticker-pink", "#ff5fa2");
  ctx.fill(blob);
  drawArtwork(ctx, paper, true);
  return { pad, scale };
}

function drawArtwork(ctx: CanvasRenderingContext2D, paper: string, withStar: boolean) {
  if (!withStar) {
    ctx.textAlign = "center";
    const display = cssVar("--font-display", "system-ui");
    const mono = cssVar("--font-geist-mono", "monospace");
    ctx.font = `800 54px ${display}, system-ui`;
    ctx.fillStyle = cssVar("--sticker-tomato", "#ff4b33");
    ctx.fillText("STICKAAH", 200, 185);
    ctx.font = `600 16px ${mono}, monospace`;
    ctx.letterSpacing = "4px";
    ctx.fillText("PEEL · STICK · BOMB", 200, 225);
    ctx.letterSpacing = "0px";
    return;
  }

  const star = new Path2D(STAR_PATH);
  ctx.lineWidth = 6;
  ctx.strokeStyle = paper;
  ctx.stroke(star);
  ctx.fillStyle = cssVar("--sticker-lemon", "#ffd23f");
  ctx.fill(star);

  const display = cssVar("--font-display", "system-ui");
  const mono = cssVar("--font-geist-mono", "monospace");
  ctx.textAlign = "center";
  ctx.font = `800 54px ${display}, system-ui`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = cssVar("--sticker-cobalt", "#2f5bff");
  ctx.strokeText("STICKAAH", 195, 190);
  ctx.fillStyle = paper;
  ctx.fillText("STICKAAH", 195, 190);

  ctx.font = `600 16px ${mono}, monospace`;
  ctx.letterSpacing = "4px";
  ctx.fillText("PEEL · STICK · BOMB", 195, 236);
  ctx.letterSpacing = "0px";
}

function tiledPattern(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  tile: number,
) {
  const pattern = ctx.createPattern(img, "repeat")!;
  const s = w / tile / img.width;
  pattern.setTransform(new DOMMatrix().scale(s, s));
  return pattern;
}

/**
 * Applies a mockup texture set to an already drawn sticker, the way a
 * Photoshop mockup does it: displace the art with a height map, blend a
 * photo texture on top, then clip everything back to the die-cut shape.
 */
export function applyMockup(
  canvas: HTMLCanvasElement,
  layers: {
    overlay?: { img: HTMLImageElement; blend: GlobalCompositeOperation; opacity: number; tile: number };
    displace?: { img: HTMLImageElement; strength: number; tile: number };
  },
) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Keep the die-cut silhouette to clip against at the end
  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  mask.getContext("2d")!.drawImage(canvas, 0, 0);

  if (layers.displace) {
    const hm = document.createElement("canvas");
    hm.width = w;
    hm.height = h;
    const hctx = hm.getContext("2d")!;
    hctx.fillStyle = tiledPattern(hctx, layers.displace.img, w, h, layers.displace.tile);
    hctx.fillRect(0, 0, w, h);
    const height = hctx.getImageData(0, 0, w, h).data;
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const k = (layers.displace.strength * w) / 1200 / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const xr = Math.min(w - 1, x + 1), xl = Math.max(0, x - 1);
        const yd = Math.min(h - 1, y + 1), yu = Math.max(0, y - 1);
        const dx = (height[(y * w + xr) * 4] - height[(y * w + xl) * 4]) * k * 4;
        const dy = (height[(yd * w + x) * 4] - height[(yu * w + x) * 4]) * k * 4;
        const sx = Math.min(w - 1, Math.max(0, Math.round(x + dx)));
        const sy = Math.min(h - 1, Math.max(0, Math.round(y + dy)));
        const j = (sy * w + sx) * 4;
        out.data[i] = src.data[j];
        out.data[i + 1] = src.data[j + 1];
        out.data[i + 2] = src.data[j + 2];
        out.data[i + 3] = src.data[i + 3];
      }
    }
    ctx.putImageData(out, 0, 0);
  }

  if (layers.overlay) {
    ctx.save();
    ctx.globalCompositeOperation = layers.overlay.blend;
    ctx.globalAlpha = layers.overlay.opacity;
    ctx.fillStyle = tiledPattern(ctx, layers.overlay.img, w, h, layers.overlay.tile);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Clip back to the die-cut shape
  ctx.save();
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

/**
 * Die-cut sticker from any transparent image: the white border is the
 * art's silhouette stamped in rings around itself, then the art on top.
 */
function drawDieCut(
  ctx: CanvasRenderingContext2D,
  art: HTMLImageElement,
  paper: string,
  border: number,
  scale: number,
  smooth: number,
) {
  // Fit the art inside the sticker box, leaving room for the border
  const room = border + 2;
  const k = Math.min((STICKER_W - room * 2) / art.width, (STICKER_H - room * 2) / art.height);
  const w = art.width * k, h = art.height * k;
  const x = (STICKER_W - w) / 2, y = (STICKER_H - h) / 2;

  // Silhouette in paper colour, at full device resolution
  const sil = document.createElement("canvas");
  sil.width = Math.ceil(w * scale);
  sil.height = Math.ceil(h * scale);
  const s = sil.getContext("2d")!;
  s.drawImage(art, 0, 0, sil.width, sil.height);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = paper;
  s.fillRect(0, 0, sil.width, sil.height);

  // Smooth die-cut path (src/lib/die-cut.ts): even offset, arcs across
  // notches, smoothed curve. Worked out at 2 cells per sticker unit.
  // The grid margin must fit the grown shape (border + arc radius) or the
  // arcs get clipped at the grid edge.
  const CELLS = 2, M = Math.ceil(border * (1.3 + 3.5 * smooth)) + 8;
  const gw = Math.ceil((STICKER_W + M * 2) * CELLS), gh = Math.ceil((STICKER_H + M * 2) * CELLS);
  const g = document.createElement("canvas");
  g.width = gw;
  g.height = gh;
  const gc = g.getContext("2d", { willReadFrequently: true })!;
  gc.drawImage(art, (x + M) * CELLS, (y + M) * CELLS, w * CELLS, h * CELLS);
  const gd = gc.getImageData(0, 0, gw, gh).data;
  const alpha = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) alpha[i] = gd[i * 4 + 3];
  const loops = dieCutOutline(alpha, gw, gh, { cell: 1 / CELLS, border, smooth });
  // back to sticker units
  for (const l of loops) for (const p of l) { p.x -= M; p.y -= M; }

  // Lay the border down with a hard edge: the 3D sticker uses alpha
  // testing, and soft edge pixels would pick up dark fringes.
  const T = ctx.getTransform();
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  const m = document.createElement("canvas");
  m.width = cw;
  m.height = ch;
  const mc = m.getContext("2d", { willReadFrequently: true })!;
  mc.setTransform(T);
  mc.fillStyle = paper;
  mc.fill(outlinePath(loops));
  const img = mc.getImageData(0, 0, cw, ch);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 127 ? 255 : 0;
  mc.putImageData(img, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(m, 0, 0);
  ctx.restore();
  lastCutLoops = loops;
  ctx.drawImage(sil, x, y, w, h);
  ctx.drawImage(art, x, y, w, h);
  return { x, y, w, h, loops };
}

export type StickerLayout = ReturnType<typeof drawSticker>;
