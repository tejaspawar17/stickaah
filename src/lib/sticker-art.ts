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

/** Cut outline from the last die-cut sticker drawn (sticker units). */
export let lastCutLoops: Pt[][] = [];

/**
 * The shape of the cut. Contour follows the art (the classic die-cut);
 * the others are fixed shapes laid around the art.
 */
export const CUT_SHAPES = ["contour", "circle", "rounded", "rectangle"] as const;
export type CutShape = (typeof CUT_SHAPES)[number];
export const CUT_SHAPE_LABEL: Record<CutShape, string> = {
  contour: "Contour",
  circle: "Circle",
  rounded: "Rounded",
  rectangle: "Rectangle",
};

/** Everything that decides the cut: real size, border, outline smoothing and shape. */
export type CutOptions = { borderMm: number; smoothing: number; sizeMm: number; shape: CutShape };

/**
 * Where the art sits and how many sticker units make a millimetre, so the
 * finished sticker's longest side is exactly `sizeMm`. The sticker is laid
 * out in a fixed 400 x 354 unit box; the scale changes with the size, so a
 * 3 mm border is thicker on a 5 cm sticker than on a 10 cm one, like in print.
 */
function fitCut(bounds: ArtBounds, cut: CutOptions) {
  const L = Math.max(10, cut.sizeMm);
  const b = Math.min(cut.borderMm, L / 4);
  const margin = 3; // keep the outline off the canvas edge
  if (cut.shape === "circle") {
    // The art's farthest opaque pixel from its centre sits one border inside the circle
    const u = (Math.min(STICKER_W, STICKER_H) - margin * 2) / L;
    const k = ((L / 2 - b) * u) / bounds.radius;
    const w = bounds.w * k, h = bounds.h * k;
    return { u, b, x: (STICKER_W - w) / 2, y: (STICKER_H - h) / 2, w, h, wMm: L, hMm: L };
  }
  // Contour, rounded and rectangle: art box plus a border all round, longest side = L
  const amax = Math.max(bounds.w, bounds.h);
  const wMm = (bounds.w / amax) * (L - 2 * b) + 2 * b;
  const hMm = (bounds.h / amax) * (L - 2 * b) + 2 * b;
  const u = Math.min((STICKER_W - margin * 2) / wMm, (STICKER_H - margin * 2) / hMm);
  const w = (wMm - 2 * b) * u, h = (hMm - 2 * b) * u;
  return { u, b, x: (STICKER_W - w) / 2, y: (STICKER_H - h) / 2, w, h, wMm, hMm };
}

type ArtBounds = { sx: number; sy: number; sw: number; sh: number; w: number; h: number; radius: number };
const boundsCache = new WeakMap<HTMLImageElement, ArtBounds>();

/**
 * The opaque part of the art (uploads often carry empty margins), and how
 * far its farthest opaque pixel is from the centre (for circle cuts).
 * Measured on a small copy, in the image's own pixels.
 */
export function artBounds(art: HTMLImageElement): ArtBounds {
  const hit = boundsCache.get(art);
  if (hit) return hit;
  const S = 256 / Math.max(art.width, art.height);
  const cw = Math.max(1, Math.round(art.width * S)), ch = Math.max(1, Math.round(art.height * S));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(art, 0, 0, cw, ch);
  const d = g.getImageData(0, 0, cw, ch).data;
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++)
      if (d[(y * cw + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = cw - 1; y1 = ch - 1; }
  // one small-copy pixel of slack so nothing gets trimmed
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(cw - 1, x1 + 1); y1 = Math.min(ch - 1, y1 + 1);
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
  let r2 = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (d[(y * cw + x) * 4 + 3] > 24) {
        // farthest corner of the pixel
        const dx = Math.abs(x + 0.5 - cx) + 0.5, dy = Math.abs(y + 0.5 - cy) + 0.5;
        r2 = Math.max(r2, dx * dx + dy * dy);
      }
  const out: ArtBounds = {
    sx: x0 / S, sy: y0 / S, sw: (x1 - x0 + 1) / S, sh: (y1 - y0 + 1) / S,
    w: (x1 - x0 + 1) / S, h: (y1 - y0 + 1) / S,
    radius: Math.sqrt(r2) / S,
  };
  boundsCache.set(art, out);
  return out;
}

/** A fixed cut shape as one outline loop in sticker units. */
function shapeLoop(shape: Exclude<CutShape, "contour">, fit: ReturnType<typeof fitCut>): Pt[] {
  const cx = STICKER_W / 2, cy = STICKER_H / 2;
  if (shape === "circle") {
    const r = (fit.wMm / 2) * fit.u, n = 240;
    return Array.from({ length: n }, (_, i) => ({ x: cx + r * Math.cos((i / n) * Math.PI * 2), y: cy + r * Math.sin((i / n) * Math.PI * 2) }));
  }
  const hw = (fit.wMm / 2) * fit.u, hh = (fit.hMm / 2) * fit.u;
  // Rectangle keeps a tiny 1 mm radius, like a real cutter; Rounded is a soft 18% of the short side
  const r = shape === "rectangle" ? Math.min(1 * fit.u, hw, hh) : Math.min(hw, hh) * 0.36;
  const pts: Pt[] = [];
  const corners: [number, number, number][] = [
    [cx + hw - r, cy + hh - r, 0],
    [cx - hw + r, cy + hh - r, Math.PI / 2],
    [cx - hw + r, cy - hh + r, Math.PI],
    [cx + hw - r, cy - hh + r, (Math.PI * 3) / 2],
  ];
  // outlinePath draws smooth curves through the points, so sample edges densely
  const step = 2;
  for (let c = 0; c < 4; c++) {
    const [ox, oy, a0] = corners[c];
    const arcN = Math.max(2, Math.ceil((r * Math.PI) / 2 / step));
    for (let i = 0; i <= arcN; i++) {
      const a = a0 + (i / arcN) * (Math.PI / 2);
      pts.push({ x: ox + r * Math.cos(a), y: oy + r * Math.sin(a) });
    }
    const [nx, ny] = corners[(c + 1) % 4];
    const a1 = a0 + Math.PI / 2;
    const sx = ox + r * Math.cos(a1), sy = oy + r * Math.sin(a1);
    const ex = nx + r * Math.cos(a1), ey = ny + r * Math.sin(a1);
    const len = Math.hypot(ex - sx, ey - sy), n = Math.floor(len / step);
    for (let i = 1; i < n; i++) pts.push({ x: sx + ((ex - sx) * i) / n, y: sy + ((ey - sy) * i) / n });
  }
  return pts;
}

export function drawSticker(
  canvas: HTMLCanvasElement,
  {
    borderMm,
    scale = 4,
    stamp = false,
    art = null,
    smoothing = 60,
    sizeMm = 75,
    shape = "contour",
  }: { scale?: number; stamp?: boolean; art?: HTMLImageElement | null } & Pick<CutOptions, "borderMm"> & Partial<CutOptions>,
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
    const fit = fitCut(artBounds(art), { borderMm, smoothing, sizeMm, shape });
    const artRect = drawDieCut(ctx, art, paper, fit, shape, smoothing / 100);
    return { pad, scale, artRect, border: fit.b * fit.u, cut: artRect.loops, unitsPerMm: fit.u, sizeMm: { w: fit.wMm, h: fit.hMm } };
  }

  // Die-cut white border
  ctx.lineJoin = "round";
  ctx.strokeStyle = paper;
  ctx.fillStyle = paper;
  ctx.lineWidth = borderMm * 2.4 * 2;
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
  fit: ReturnType<typeof fitCut>,
  shape: CutShape,
  smooth: number,
) {
  const scale = ctx.getTransform().a;
  const border = fit.b * fit.u;
  // The art's opaque part fills the fitted box; any empty margin in the file is dropped
  const bd = artBounds(art);
  const kx = fit.w / bd.w, ky = fit.h / bd.h;
  const w = art.width * kx, h = art.height * ky;
  const x = fit.x - bd.sx * kx, y = fit.y - bd.sy * ky;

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
  const CELLS = 2, M = Math.ceil(border * (1.2 + 1.6 * smooth)) + 8;
  let loops: Pt[][];
  if (shape !== "contour") loops = [shapeLoop(shape, fit)];
  else {
  const gw = Math.ceil((STICKER_W + M * 2) * CELLS), gh = Math.ceil((STICKER_H + M * 2) * CELLS);
  const g = document.createElement("canvas");
  g.width = gw;
  g.height = gh;
  const gc = g.getContext("2d", { willReadFrequently: true })!;
  gc.drawImage(art, (x + M) * CELLS, (y + M) * CELLS, w * CELLS, h * CELLS);
  const gd = gc.getImageData(0, 0, gw, gh).data;
  const alpha = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i++) alpha[i] = gd[i * 4 + 3];
  loops = dieCutOutline(alpha, gw, gh, { cell: 1 / CELLS, border, smooth });
  // back to sticker units
  for (const l of loops) for (const p of l) { p.x -= M; p.y -= M; }
  }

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
