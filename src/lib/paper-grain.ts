/**
 * Our own paper, made in code (13 Dec). Tejas's Design Syndrome paper scans
 * are the look to match, but their licence forbids redistribution, and the
 * repo is public, so nothing from those files ships. Each paper is a
 * repeating tile:
 *   height  the paper's surface (grain, mottle, fibres), lit like the Bloom
 *           Card paper PSD: shadows Multiply 50%, highlights Screen 57%,
 *           and also turned into a normal map so the cursor light catches it
 *   tone    dark specks and mottle (Multiply)
 *   light   white specks, like the TRANSPARENT overlays (Screen)
 */

import { composite, relief } from "./layer-engine";

export type PaperKind = "newsprint" | "wove";

type Tile = { size: number; height: Float32Array; tone: Uint8ClampedArray; light: Uint8ClampedArray };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repeating value noise, `cell` px per lattice step, smooth (cubic) between. */
function noise(size: number, cell: number, R: () => number) {
  const n = Math.max(1, Math.round(size / cell));
  const g = new Float32Array(n * n).map(() => R());
  const out = new Float32Array(size * size);
  const st = n / size;
  for (let y = 0; y < size; y++) {
    const fy = y * st, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % n) * n, r1 = ((y0 + 1) % n) * n;
    for (let x = 0; x < size; x++) {
      const fx = x * st, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % n, c1 = (x0 + 1) % n;
      const a = g[r0 + c0] + (g[r0 + c1] - g[r0 + c0]) * sx;
      const b = g[r1 + c0] + (g[r1 + c1] - g[r1 + c0]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** Draws on a size x size canvas so shapes crossing an edge wrap round. */
function wrapCanvas(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    ctx.save();
    ctx.translate(ox, oy);
    draw(ctx);
    ctx.restore();
  }
  return ctx.getImageData(0, 0, size, size).data;
}

/** A ragged speck: a few overlapping blobs. */
function speck(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, R: () => number) {
  ctx.beginPath();
  const k = 2 + Math.floor(R() * 3);
  for (let i = 0; i < k; i++) {
    const a = R() * Math.PI * 2, d = r * R() * 0.9;
    ctx.moveTo(x + Math.cos(a) * d + r, y + Math.sin(a) * d);
    ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.5 + R() * 0.6), r * (0.3 + R() * 0.5), R() * Math.PI, 0, Math.PI * 2);
  }
  ctx.fill();
}

const cache = new Map<PaperKind, Tile>();

export function paperTile(kind: PaperKind): Tile {
  const hit = cache.get(kind);
  if (hit) return hit;
  const size = 1024;
  const R = rng(kind === "newsprint" ? 1303 : 2512);
  const H = new Float32Array(size * size);
  const add = (f: Float32Array, k: number) => { for (let i = 0; i < H.length; i++) H[i] += (f[i] - 0.5) * k; };

  let toneData: Uint8ClampedArray;
  let lightData: Uint8ClampedArray;
  if (kind === "newsprint") {
    // Recycled newsprint (matched to scan 03 + TRANSPARENT44): sharp fine
    // grain, soft cloudy mottle, short scratchy fibres, dark and white specks
    add(noise(size, 1.3, R), 0.55);
    add(noise(size, 3, R), 0.35);
    add(noise(size, 14, R), 0.25);
    add(noise(size, 70, R), 0.35);
    const fib = wrapCanvas(size, (ctx) => {
      ctx.lineCap = "round";
      for (let i = 0; i < 900; i++) {
        const x = R() * size, y = R() * size, len = 6 + R() * 26, a = (R() - 0.5) * 1.2 + (R() < 0.5 ? 0 : Math.PI);
        const bend = (R() - 0.5) * 0.9;
        ctx.strokeStyle = R() < 0.6 ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.9)";
        ctx.lineWidth = 0.6 + R() * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a + bend) * len * 0.5, y + Math.sin(a + bend) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    });
    // White fibre strokes are ridges, black ones are grooves
    for (let i = 0, j = 0; j < H.length; i += 4, j++) {
      if (fib[i + 3] > 0) H[j] += ((fib[i] / 255) * 2 - 1) * (fib[i + 3] / 255) * 0.35;
    }
    toneData = wrapCanvas(size, (ctx) => {
      ctx.fillStyle = "rgba(40,32,24,0.95)";
      for (let i = 0; i < 70; i++) speck(ctx, R() * size, R() * size, 0.6 + R() * R() * 3.2, R);
      ctx.fillStyle = "rgba(90,78,60,0.45)";
      for (let i = 0; i < 220; i++) speck(ctx, R() * size, R() * size, 0.5 + R() * 1.2, R);
    });
    lightData = wrapCanvas(size, (ctx) => {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 520; i++) speck(ctx, R() * size, R() * size, 0.4 + R() * R() * 1.6, R);
    });
  } else {
    // Wove cream stamp paper (matched to scan 2.png): a soft pebbly felt
    // grain with almost no fibres, and a few faint specks
    add(noise(size, 2.2, R), 0.25);
    add(noise(size, 5, R), 0.6);
    add(noise(size, 11, R), 0.35);
    add(noise(size, 90, R), 0.15);
    toneData = wrapCanvas(size, (ctx) => {
      ctx.fillStyle = "rgba(120,100,70,0.5)";
      for (let i = 0; i < 40; i++) speck(ctx, R() * size, R() * size, 0.5 + R() * 1.2, R);
    });
    lightData = wrapCanvas(size, (ctx) => {
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      for (let i = 0; i < 160; i++) speck(ctx, R() * size, R() * size, 0.5 + R() * 1.0, R);
    });
  }
  const tile = { size, height: H, tone: toneData, light: lightData };
  cache.set(kind, tile);
  return tile;
}

const SETTINGS: Record<PaperKind, { grain: number; shadows: number; highlights: number; normal: number; specks: number; light: number; tone?: string }> = {
  newsprint: { grain: 1.1, shadows: 0.5, highlights: 0.57, normal: 1.4, specks: 1, light: 0.45 },
  // Paper tone from scan 2.png: a warm off-white
  wove: { grain: 0.9, shadows: 0.5, highlights: 0.57, normal: 1.0, specks: 0.8, light: 0.4, tone: "#efe8da" },
};

/**
 * Lays the paper over the whole drawn sticker, ink included (so the grain
 * shows through the print, as it does on a real sheet), and returns a
 * matching normal map for the 3D light. `scale` = tile px per canvas px.
 */
export function paperOverlay(canvas: HTMLCanvasElement, kind: PaperKind, scale = 1) {
  const { width: w, height: h } = canvas;
  const t = paperTile(kind);
  const S = SETTINGS[kind];
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const n = t.size;
  const height = new Float32Array(w * h);
  const tone = new ImageData(w, h);
  const light = new ImageData(w, h);
  for (let y = 0, j = 0; y < h; y++) {
    const ty = Math.floor(y * scale) % n;
    for (let x = 0; x < w; x++, j++) {
      const k = ty * n + (Math.floor(x * scale) % n);
      height[j] = t.height[k];
      const i = j * 4, q = k * 4;
      // tone: paint the speck colour where it has alpha, white elsewhere (Multiply)
      const ta = (t.tone[q + 3] / 255) * S.specks;
      tone.data[i] = 255 - (255 - t.tone[q]) * ta;
      tone.data[i + 1] = 255 - (255 - t.tone[q + 1]) * ta;
      tone.data[i + 2] = 255 - (255 - t.tone[q + 2]) * ta;
      tone.data[i + 3] = 255;
      const la = (t.light[q + 3] / 255) * S.specks;
      light.data[i] = light.data[i + 1] = light.data[i + 2] = 255 * la;
      light.data[i + 3] = 255;
    }
  }
  const { highlights, shadows } = relief(height, w, h, { strength: S.grain });
  const base = ctx.getImageData(0, 0, w, h);
  composite(base, [
    ...(S.tone ? [{ src: S.tone, mode: "multiply" as const, opacity: 1 }] : []),
    { src: shadows, mode: "multiply", opacity: S.shadows },
    { src: highlights, mode: "screen", opacity: S.highlights },
    { src: tone, mode: "multiply", opacity: 1 },
    { src: light, mode: "screen", opacity: S.light },
  ]);
  ctx.putImageData(base, 0, 0);

  // Normal map (canvas layout: the texture flips it, so green uses +dh/dy)
  const nc = document.createElement("canvas");
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext("2d")!;
  const nimg = nctx.createImageData(w, h);
  const at = (x: number, y: number) => height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = ((at(x + 1, y) - at(x - 1, y)) / 2) * S.normal, dy = ((at(x, y + 1) - at(x, y - 1)) / 2) * S.normal;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    nimg.data[i + 3] = 255;
  }
  nctx.putImageData(nimg, 0, 0);
  return nc;
}

/**
 * A real paper scan (Kmixc Paper Textures, licensed for websites; the file
 * is hosted outside the public repo), laid over the whole sticker like the
 * Bloom Card paper PSD:
 *   the scan, levelled so its paper reads white, on Multiply  (folds, stains, specks)
 *   its highlights (brighter than the paper) on Screen          (ridges light up)
 * Fitted to cover the sticker like a Photoshop smart object. Also returns a
 * normal map from the scan's shading, so the cursor light catches the folds.
 */
export function scanPaperOverlay(
  canvas: HTMLCanvasElement,
  scan: HTMLImageElement,
  opts: {
    shadows?: number;
    highlights?: number;
    normal?: number;
    zoom?: number;
    tone?: string;
    /** Ribbed (laid) paper: fine parallel ribs `pitch` px apart, with sparse chain lines across them */
    ribs?: { pitch: number; strength: number; chain?: number; vertical?: boolean };
  } = {},
) {
  const { width: w, height: h } = canvas;
  const shadowsOp = opts.shadows ?? 0.5, highlightsOp = opts.highlights ?? 0.57;
  // Cover-fit the scan
  const sc = document.createElement("canvas");
  sc.width = w;
  sc.height = h;
  const sctx = sc.getContext("2d", { willReadFrequently: true })!;
  const k = Math.max(w / scan.width, h / scan.height) * (opts.zoom ?? 1);
  const dw = scan.width * k, dh = scan.height * k;
  sctx.drawImage(scan, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const s = sctx.getImageData(0, 0, w, h).data;
  // The paper's own level: a high percentile of luminance, so most paper maps to white
  const hist = new Uint32Array(256);
  for (let i = 0; i < s.length; i += 16) hist[Math.round(s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11)]++;
  let total = 0;
  for (const c of hist) total += c;
  let acc = 0, paper = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.6) { paper = v; break; } }
  const P = Math.max(1, paper) / 255;
  const lum = new Float32Array(w * h);
  const shadows = new ImageData(w, h);
  const highlights = new ImageData(w, h);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
    const L = (s[i] * 0.3 + s[i + 1] * 0.59 + s[i + 2] * 0.11) / 255;
    lum[j] = L;
    for (let c = 0; c < 3; c++) shadows.data[i + c] = Math.min(255, (s[i + c] / 255 / P) * 255);
    const hv = Math.max(0, Math.min(1, (L - P) / Math.max(0.02, 1 - P)));
    highlights.data[i] = highlights.data[i + 1] = highlights.data[i + 2] = hv * 255;
    shadows.data[i + 3] = highlights.data[i + 3] = 255;
  }
  // Ribbed paper: a height field of laid lines (soft, slightly wavy and uneven,
  // like a real mould) plus chain lines, lit like the scan and added to the
  // normal map so the ribs catch the light
  let ribLayers: { highlights: ImageData; shadows: ImageData } | null = null;
  if (opts.ribs) {
    const { pitch, strength } = opts.ribs;
    const chain = opts.ribs.chain ?? pitch * 22;
    const R = rng(77);
    const wob = noise(256, 32, R);
    const rib = new Float32Array(w * h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        // Vertical ribs: swap axes so the laid lines run top to bottom
        const x = opts.ribs.vertical ? py : px, y = opts.ribs.vertical ? px : py;
        const n = wob[(y & 255) * 256 + (x & 255)];
        const yy = y + Math.sin(x * 0.004 + y * 0.0007) * pitch * 0.35 + (n - 0.5) * pitch * 0.25;
        const laid = 0.5 + 0.5 * Math.cos((yy / pitch) * Math.PI * 2);
        const cx = (x + (n - 0.5) * 6) / chain;
        const cd = Math.abs(cx - Math.round(cx)) * chain; // px from nearest chain line
        const chainV = Math.exp(-(cd * cd) / (pitch * pitch * 0.8));
        rib[py * w + px] = (laid * (0.75 + 0.5 * n) + chainV * 0.6) * 0.045 * strength;
      }
    }
    for (let j = 0; j < lum.length; j++) lum[j] += rib[j];
    ribLayers = relief(rib, w, h, { strength: 8 });
  }

  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const base = ctx.getImageData(0, 0, w, h);
  composite(base, [
    ...(ribLayers
      ? [
          { src: ribLayers.shadows, mode: "multiply" as const, opacity: shadowsOp },
          { src: ribLayers.highlights, mode: "screen" as const, opacity: highlightsOp },
        ]
      : []),
    ...(opts.tone ? [{ src: opts.tone, mode: "multiply" as const, opacity: 1 }] : []),
    { src: shadows, mode: "multiply", opacity: shadowsOp },
    { src: highlights, mode: "screen", opacity: highlightsOp },
  ]);
  ctx.putImageData(base, 0, 0);

  const nc = document.createElement("canvas");
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext("2d")!;
  const nimg = nctx.createImageData(w, h);
  const kN = opts.normal ?? 6;
  const at = (x: number, y: number) => lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = ((at(x + 1, y) - at(x - 1, y)) / 2) * kN, dy = ((at(x, y + 1) - at(x, y - 1)) / 2) * kN;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    nimg.data[i] = (-dx / l * 0.5 + 0.5) * 255;
    nimg.data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    nimg.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    nimg.data[i + 3] = 255;
  }
  nctx.putImageData(nimg, 0, 0);
  return nc;
}
