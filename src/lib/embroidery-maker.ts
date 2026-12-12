/**
 * Embroidery stitch maker (Tejas, 12 Dec, approved as "round 6").
 *
 * Turns the flat sticker (art + white border) into what an embroidery
 * machine would sew, the way Substance Sampler's Embroidery filter does:
 *  - the art is split into thread colours (flat colour only, no shading),
 *  - every colour area gets a raised outline of slanted oval stitches along
 *    its edge, stamped one by one along the traced outline,
 *  - inside, the lightest big area is a low twill, the others a raised bead
 *    fill, with a little hand-made irregularity everywhere.
 * The result is a height field -> normal map + shade (ambient occlusion)
 * map. All the shading comes from those maps and the real 3D light; nothing
 * is painted into the colour. Numbers were measured from Sampler's height
 * map of Tejas's "CALL ME IF YOU GET LOST" patch (2048 px, patch 1660 px
 * wide) and scale with the patch size here.
 */
import { traceLoops } from "./contour";

export type EmbroideryMaps = { normal: HTMLCanvasElement; ao: HTMLCanvasElement; fuzz?: HTMLCanvasElement; height?: HTMLCanvasElement };
export type EmbroideryData = { colour: Uint8ClampedArray; normal: Uint8ClampedArray; ao: Uint8ClampedArray; fuzz?: Uint8ClampedArray; height?: Uint8ClampedArray; w: number; h: number; aw: number; ah: number };

// Approved settings (round6-params.txt)
const P = {
  Pc: 7.5, // stitch spacing along an outline
  Wc: 16, // outline width
  tilt: 42, // stitch lean against the outline, degrees
  tiltJ: 9,
  hw: 5.5, // stitch half width
  hl: 0.55, // stitch half length, x outline width
  pw: 0.5, // stitch roundness (lower = plumper top)
  pj: 0.8, // stitch position jitter
  lift: 0.08,
  cmin: 0.3, // skip a stitch whose centre sits this close to another edge (no corner strays)
  topV: 0.22,
  lenV: 0.17,
  blur: 1.4,
  bU: 0.7, // twill bead length, x spacing
  bV: 0.38, // twill bead width, x row spacing
  bAmp: 0.24,
  wob: 0.8, // twill row wobble, px
  rowV: 0.12,
  puck: 0.018, // soft fabric pucker
  edgeWarp: 0.5, // fuzzy colour edges
  round: 3, // rounded corners
  normal: 19,
};
const REF_PATCH = 1660; // patch width in px the numbers were measured at

const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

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

/** Smooth random field with roughly unit spread and feature size ~sigma px. */
function field(w: number, h: number, sigma: number, seed: number) {
  const cell = Math.max(2, sigma * 2.5);
  const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
  const r = rng(seed);
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = r() * 2 - 1;
  const out = new Float32Array(w * h);
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) {
    const fy = y / cell, iy = Math.floor(fy), ty = sm(fy - iy);
    for (let x = 0; x < w; x++) {
      const fx = x / cell, ix = Math.floor(fx), tx = sm(fx - ix);
      const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
      out[y * w + x] = ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty) * 2.2;
    }
  }
  return out;
}

/** Separable box blur, 3 passes ~ gaussian of the given sigma. */
function blur(src: Float32Array, w: number, h: number, sigma: number) {
  if (sigma <= 0.3) return src.slice();
  const r = Math.max(1, Math.round(sigma * 0.9));
  const a = src.slice();
  const b = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0;
      const row = y * w;
      for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[row + x] = acc / (2 * r + 1);
        acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = acc / (2 * r + 1);
        acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

const INF = 1e20;
function dt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
/** Distance from each pixel inside `inside` to the nearest pixel outside it. */
function insideDistance(inside: Uint8Array, w: number, h: number) {
  const n = Math.max(w, h);
  const f = new Float32Array(n), d = new Float32Array(n), z = new Float32Array(n + 1), v = new Int32Array(n);
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = inside[i] ? INF : 0;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    dt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    dt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
}

/** Thread colours: a few flat colours picked from the art (k-means). */
function palette(px: Uint8ClampedArray, mask: Uint8Array, maxK = 6) {
  const idx: number[] = [];
  const step = Math.max(1, Math.floor(mask.reduce((a, b) => a + b, 0) / 40000));
  let c = 0;
  for (let j = 0; j < mask.length; j++) if (mask[j] && c++ % step === 0) idx.push(j);
  const col = (j: number) => [px[j * 4], px[j * 4 + 1], px[j * 4 + 2]];
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // farthest-point start, then a few k-means rounds
  const cent: number[][] = [col(idx[0])];
  while (cent.length < maxK) {
    let best = -1, bj = 0;
    for (const j of idx) {
      const p = col(j);
      let m = INF;
      for (const q of cent) m = Math.min(m, d2(p, q));
      if (m > best) { best = m; bj = j; }
    }
    if (best < 75 * 75) break; // only clearly different colours become threads
    cent.push(col(bj));
  }
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (const j of idx) {
      const p = col(j);
      let bi = 0, bm = INF;
      cent.forEach((q, i) => { const m = d2(p, q); if (m < bm) { bm = m; bi = i; } });
      sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; sum[bi][3]++;
    }
    for (let i = 0; i < cent.length; i++) if (sum[i][3]) cent[i] = [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]];
    // drop colours that cover almost nothing (anti-aliased edge pixels)
    for (let i = cent.length - 1; i >= 0; i--) if (sum[i][3] < idx.length * 0.004 && cent.length > 1) cent.splice(i, 1);
  }
  return cent;
}

/**
 * The stitch maker itself, on raw pixels so it can run in a worker:
 * RGBA in -> flat thread colours, normal map and shade map out.
 */
/** A tiling knit height tile (0..1); when given, art areas become knit instead of bead fill. */
export type KnitTile = { h: Float32Array; tw: number; th: number; cols: number; rows?: number; id?: Int32Array; heather?: Float32Array };
const KNIT_HEATHER = 0.14; // +-14% lightness between fibres
const KNIT_ACROSS = 42; // knit columns across the whole patch (~45 across the art, like Tejas's ref)

/**
 * Our own knitted-wool height tile (stockinette): each column is a stack of
 * two slanted, plump legs (a herringbone of "^"), with fibre streaks along
 * each leg and a groove between columns. Measured against Tejas's Sampler
 * Knitted Wool height map (12 Dec): leg tilt ~20 deg off vertical, column
 * profile corr 0.97, same height spread. 8 columns x 19 rows, 512 px, tiles.
 */
export function makeKnitTile(): KnitTile {
  const N = 1024, COLS = 16, ROWS = 38, cw = N / COLS; // big repeat so it never reads as a grid
  const K = { theta: 35, La: 0.48, Wa: 0.18, pw: 0.8, cx: 0.22, fib: 0.12, ramp: 0.7, rowH: COLS / ROWS, body: 0.25, bw: 0.47, jit: 0.06, sizeV: 0.12, tiltJ: 0.07, topV: 0.16, fuzz: 0.07, twist: 0.5, plyD: 0.3 };
  const hs = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };
  const vn = (z: number, sd: number) => { const i = Math.floor(z); let f = z - i; f = f * f * (3 - 2 * f); return hs(i, sd, 7) * (1 - f) + hs(i + 1, sd, 7) * f; };
  const th = (K.theta * Math.PI) / 180;
  const raw = new Float32Array(N * N);
  const id = new Int32Array(N * N);
  const heather = new Float32Array(N * N).fill(0.5); // fibre-to-fibre lightness of the yarn, 0..1
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u = px / cw, v = py / cw;
    const col = Math.floor(u), fu = u - col - 0.5, au = Math.abs(fu), side = fu < 0 ? -1 : 1;
    const vr = v / K.rowH;
    let H = 0, bestQ = -1e9, bestId = 0, heat = 0.5;
    for (let dr = -1; dr <= 1; dr++) {
      const row = Math.floor(vr) + dr;
      const cm = ((col % COLS) + COLS) % COLS, rm = ((row % ROWS) + ROWS) % ROWS;
      const seed = hs(cm, rm, side);
      const sz = 1 + K.sizeV * (2 * seed - 1);
      const cy = (row + 0.5 + (K.jit * (2 * hs(rm, cm, side + 3) - 1)) / K.rowH) * K.rowH;
      const x = au - K.cx, y = v - cy;
      // every stitch a little different: lean, size, height
      const tj = (hs(cm * 3.7, rm, side + 9) * 2 - 1) * K.tiltJ, cc = Math.cos(th + tj), ss = Math.sin(th + tj);
      const t = (y * cc + x * ss) / (K.La * sz), w = (x * cc - y * ss) / (K.Wa * sz);
      const q = 1 - t * t - w * w;
      if (q > bestQ) { bestQ = q; bestId = ((row + 1) * COLS + col) * 2 + (side > 0 ? 1 : 0); } // unwrapped row, so stitches crossing the tile edge keep one id
      if (q <= 0) continue;
      const prof = Math.pow(Math.sqrt(q), K.pw);
      // yarn = plies twisted together: ridges running along each leg with a slight twist (matched by eye to Sampler)
      const ply = Math.abs(Math.cos(Math.PI * (w * 1.5 + t * K.twist + seed * 2)));
      const fib = 1 - K.plyD * (1 - Math.pow(ply, 0.6)) + K.fib * 0.5 * (2 * vn(w * 21 - t * 1.3, seed * 53) - 1)
        + K.fuzz * (2 * vn(w * 43 + t * 4.1, seed * 17) - 1) * (0.5 + 0.5 * vn(t * 3 + w, seed * 29)); // fine fuzzy fibres
      const ramp = 1 - K.ramp * Math.min(1, Math.max(0, (t + 1) / 2));
      const hv = prof * ramp * fib * (1 - K.topV * hs(rm, cm * 1.9, side + 5));
      if (hv > H) { H = hv; heat = 0.65 * vn(w * 16 + t * 0.5, seed * 71) + 0.35 * vn(w * 37 - t, seed * 13); }
    }
    const body = Math.pow(Math.max(0, 1 - (au / K.bw) ** 4), 0.5) * K.body;
    raw[py * N + px] = 0.3 + 0.7 * Math.min(1, Math.max(H, body));
    id[py * N + px] = bestId;
    heather[py * N + px] = heat;
  }
  // soft wrap blur (~0.8 px), then stretch to the reference's height spread
  const b = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const wgt = (dx ? 0.5 : 1) * (dy ? 0.5 : 1);
      sum += raw[((y + dy + N) % N) * N + ((x + dx + N) % N)] * wgt;
    }
    b[y * N + x] = sum / 4;
  }
  const sorted = Float32Array.from(b).sort();
  const lo = sorted[Math.floor(sorted.length * 0.05)], hi = sorted[Math.floor(sorted.length * 0.95)];
  for (let j = 0; j < b.length; j++) b[j] = Math.min(1, Math.max(0, ((b[j] - lo) / (hi - lo)) * 0.6 + 0.38));
  return { h: b, tw: N, th: N, cols: COLS, rows: ROWS, id, heather };
}

export function buildEmbroidery(px: Uint8ClampedArray, w: number, h: number, knit?: KnitTile): EmbroideryData {
  const orig = knit ? px.slice() : null;
  const n = w * h;
  const mask = new Uint8Array(n);
  let x0 = w, x1 = 0;
  for (let j = 0; j < n; j++) if (px[j * 4 + 3] >= 128) { mask[j] = 1; const x = j % w; if (x < x0) x0 = x; if (x > x1) x1 = x; }
  // Stitch size keeps the approved proportion to the patch (1660 px reference)
  // x1.25: the app shows the sticker smaller than the Stager render, so
  // stitches a touch bigger keep the same read on screen
  const s = Math.max(0.45, ((x1 - x0) / REF_PATCH) * 1.25);

  // 1. thread colours
  const cent = palette(px, mask);
  let K = cent.length;
  let lab = new Int8Array(n).fill(-1);
  for (let j = 0; j < n; j++) {
    if (!mask[j]) continue;
    let bi = 0, bm = INF;
    for (let i = 0; i < K; i++) {
      const m = (px[j * 4] - cent[i][0]) ** 2 + (px[j * 4 + 1] - cent[i][1]) ** 2 + (px[j * 4 + 2] - cent[i][2]) ** 2;
      if (m < bm) { bm = m; bi = i; }
    }
    lab[j] = bi;
  }
  // 1a. thin tentacles of a colour (narrower than a stitch outline) can't be
  // sewn: open each colour by ~0.45 outline widths and let the neighbours fill in
  {
    const r = 0.3 * P.Wc * s;
    const keep = new Int8Array(n).fill(-1);
    for (let i = 0; i < K; i++) {
      const m = new Uint8Array(n);
      for (let j = 0; j < n; j++) m[j] = lab[j] === i ? 1 : 0;
      const d = insideDistance(m, w, h);
      const notCore = new Uint8Array(n);
      for (let j = 0; j < n; j++) notCore[j] = d[j] > r ? 0 : 1;
      const dc = insideDistance(notCore, w, h); // distance to the colour's core
      for (let j = 0; j < n; j++) if (m[j] && dc[j] <= r + 0.75) keep[j] = i;
    }
    // removed pixels take the colour of their nearest kept neighbour
    for (let it = 0; it < Math.ceil(r * 3); it++) {
      let left = 0;
      const prev = keep.slice();
      for (let j = 0; j < n; j++) {
        if (lab[j] < 0 || prev[j] >= 0) continue;
        const x = j % w;
        const q = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w];
        let got = -1;
        for (const k of q) if (k >= 0 && k < n && prev[k] >= 0) { got = prev[k]; break; }
        if (got >= 0) keep[j] = got; else left++;
      }
      if (!left) break;
    }
    for (let j = 0; j < n; j++) if (lab[j] >= 0 && keep[j] >= 0) lab[j] = keep[j];
  }
  // 1b. like a digitiser: slivers and crumbs too small to sew merge into
  // the colour around them (removes the "contour lines" of soft shading)
  {
    const WcS = P.Wc * s;
    for (let pass = 0; pass < 2; pass++) {
      const D = new Float32Array(n);
      for (let i = 0; i < K; i++) {
        const m = new Uint8Array(n);
        for (let j = 0; j < n; j++) m[j] = lab[j] === i ? 1 : 0;
        const d = insideDistance(m, w, h);
        for (let j = 0; j < n; j++) if (m[j]) D[j] = d[j];
      }
      const comp = new Int32Array(n).fill(-1);
      const stack = new Int32Array(n);
      let id = 0;
      for (let j0 = 0; j0 < n; j0++) {
        if (lab[j0] < 0 || comp[j0] >= 0) continue;
        const L = lab[j0];
        let sp = 0, cnt = 0, maxD = 0;
        const votes = new Map<number, number>();
        const members: number[] = [];
        stack[sp++] = j0; comp[j0] = id;
        while (sp) {
          const j = stack[--sp];
          members.push(j); cnt++;
          if (D[j] > maxD) maxD = D[j];
          const x = j % w;
          const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w];
          for (const q of nb) {
            if (q < 0 || q >= n) continue;
            if (lab[q] === L) { if (comp[q] < 0) { comp[q] = id; stack[sp++] = q; } }
            else if (lab[q] >= 0) votes.set(lab[q], (votes.get(lab[q]) ?? 0) + 1);
          }
        }
        id++;
        if ((cnt < (1.6 * WcS) ** 2 || maxD < 0.45 * WcS) && votes.size) {
          let to = L, best = -1;
          for (const [k, v] of votes) if (v > best) { best = v; to = k; }
          for (const j of members) lab[j] = to;
        }
      }
    }
  }
  // 2. round the corners a little: soft vote between neighbouring colours
  {
    const best = new Float32Array(n).fill(-1);
    const out = new Int8Array(n).fill(-1);
    for (let i = -1; i < K; i++) {
      const m = new Float32Array(n);
      for (let j = 0; j < n; j++) m[j] = lab[j] === i ? 1 : 0;
      const b = blur(m, w, h, P.round * s);
      for (let j = 0; j < n; j++) if (b[j] > best[j]) { best[j] = b[j]; out[j] = i; }
    }
    lab = out;
  }
  // 3. slightly fuzzy edges: nudge where each pixel reads its colour from
  {
    const a = field(w, h, 2.5 * s, 11), b = field(w, h, 12 * s, 12), c = field(w, h, 2.5 * s, 13), d = field(w, h, 12 * s, 14);
    const out = new Int8Array(n);
    const k = P.edgeWarp * s;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x;
      const sy = Math.round(y + (a[j] * 1.3 + b[j]) * k), sx = Math.round(x + (c[j] * 1.3 + d[j]) * k);
      out[j] = lab[Math.min(h - 1, Math.max(0, sy)) * w + Math.min(w - 1, Math.max(0, sx))];
    }
    lab = out;
  }
  // The background twill is the lightest big area (the patch base or the white border)
  const area = new Float64Array(K);
  let total = 0;
  for (let j = 0; j < n; j++) if (lab[j] >= 0) { area[lab[j]]++; total++; }
  let bg = 0, bestL = -1;
  for (let i = 0; i < K; i++) {
    const L = 0.2126 * cent[i][0] + 0.7152 * cent[i][1] + 0.0722 * cent[i][2];
    if (area[i] > total * 0.05 && L > bestL) { bestL = L; bg = i; }
  }

  // Knit: only the outer border keeps the white twill; enclosed areas of the
  // same colour (eye whites) are knitted like the rest of the art
  if (knit) {
    const seen = new Uint8Array(n), stack: number[] = [];
    for (let j = 0; j < n; j++) {
      if (lab[j] !== bg) continue;
      const x = j % w, y = (j / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || lab[j - 1] < 0 || lab[j + 1] < 0 || lab[j - w] < 0 || lab[j + w] < 0) { seen[j] = 1; stack.push(j); }
    }
    while (stack.length) {
      const j = stack.pop()!, x = j % w;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
        if (k < 0 || k >= n || seen[k] || lab[k] !== bg) continue;
        seen[k] = 1; stack.push(k);
      }
    }
    let inner = false;
    for (let j = 0; j < n; j++) if (lab[j] === bg && !seen[j]) { lab[j] = K; inner = true; }
    if (inner) { cent.push(cent[bg]); K++; }
  }

  // 4. height field
  const H = new Float32Array(n);
  // knit: which stitch each pixel belongs to (one yarn colour per stitch)
  const cellOf = knit?.id ? new Float64Array(n).fill(-1) : null;
  const heatAt = knit?.heather ? new Float32Array(n).fill(0.5) : null;
  const WU = field(w, h, 14 * s, 1), WV = field(w, h, 14 * s, 2), PK = field(w, h, 60 * s, 3);
  const R = rng(7);
  const Wc = P.Wc * s, Pc = P.Pc * s;
  for (let i = 0; i < K; i++) {
    const r = new Uint8Array(n);
    let cnt = 0;
    for (let j = 0; j < n; j++) if (lab[j] === i) { r[j] = 1; cnt++; }
    if (cnt < 20) continue;
    const isBg = i === bg;
    const fill = isBg ? 0.21 : 0.38, peak = isBg ? 0.5 : 0.66;
    if (knit && !isBg) {
      // knitted area: the knit tile repeats across it, no outline cord
      const sc = ((x1 - x0) / KNIT_ACROSS) / (knit.tw / knit.cols); // maker px per tile px
      const { h: kh, tw, th } = knit;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const j = y * w + x;
        if (!r[j]) continue;
        const u = x / sc + WU[j] * P.wob, v = y / sc + WV[j] * P.wob;
        const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
        const a = (yy: number, xx: number) => kh[(((yy % th) + th) % th) * tw + (((xx % tw) + tw) % tw)];
        const hv = (a(y0, x0) * (1 - fx) + a(y0, x0 + 1) * fx) * (1 - fy) + (a(y0 + 1, x0) * (1 - fx) + a(y0 + 1, x0 + 1) * fx) * fy;
        if (knit.id && cellOf) {
          const xr = Math.round(u), yr = Math.round(v);
          const tx = Math.floor(xr / tw), ty = Math.floor(yr / th);
          const lid = knit.id[(((yr % th) + th) % th) * tw + (((xr % tw) + tw) % tw)];
          // global stitch id: tile position + the stitch's unwrapped row/column
          const kc = knit.cols, kr = knit.rows ?? 1, sd = lid & 1, cr = lid >> 1;
          const gr = ty * kr + Math.floor(cr / kc) - 1, gc = tx * kc + (cr % kc);
          cellOf[j] = ((gr + 4096) * 8192 + (gc + 4096)) * 2 + sd;
          if (heatAt && knit.heather) heatAt[j] = knit.heather[(((yr % th) + th) % th) * tw + (((xr % tw) + tw) % tw)];
        }
        H[j] = 0.18 + 0.5 * hv;
      }
      continue;
    }
    const [Srow, B, ang] = isBg ? [12.5 * s, 8 * s, 45] : [8 * s, 8 * s, -45];
    const ca = Math.cos((ang * Math.PI) / 180), sa = Math.sin((ang * Math.PI) / 180);
    const layer = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (!r[j]) continue;
      const tu = (x * ca + y * sa) / s + WU[j] * P.wob, tv = (-x * sa + y * ca) / s + WV[j] * P.wob;
      const v = tv / (Srow / s), row = Math.floor(v);
      const u = tu / (B / s) + 0.5 * row, col = Math.floor(u);
      const fu = u - col - 0.5, fv = v - row - 0.5;
      const ju = (hash(row * 3.1, col) - 0.5) * 0.16, jv = (hash(col * 1.7, row) - 0.5) * 0.14;
      let ru = 0.55, rv = 0.44, amp = 0.16;
      if (isBg) { ru = P.bU; rv = P.bV; amp = P.bAmp; }
      rv *= 1 - P.rowV + 2 * P.rowV * hash(row, i * 7);
      amp *= 1 - P.rowV + 2 * P.rowV * hash(row * 1.3, i * 5 + 1);
      const q = 1 - ((fu - ju) / ru) ** 2 - ((fv - jv) / rv) ** 2;
      const bead = q > 0 ? Math.pow(Math.sqrt(q), 0.6) : 0;
      const jit = 0.75 + 0.5 * hash(row, col + i * 17);
      layer[j] = fill - amp * 0.45 + amp * bead * jit;
    }
    // outline stitches
    const D = insideDistance(r, w, h);
    const out = new Uint8Array(n);
    for (let j = 0; j < n; j++) out[j] = r[j] ? 0 : 1;
    const Dout = insideDistance(out, w, h);
    const sd = new Float32Array(n);
    for (let j = 0; j < n; j++) sd[j] = D[j] - Dout[j];
    const sdb = blur(sd, w, h, 3);
    const grad = (x: number, y: number) => {
      const xi = Math.min(w - 2, Math.max(1, Math.round(x))), yi = Math.min(h - 2, Math.max(1, Math.round(y)));
      return [sdb[yi * w + xi + 1] - sdb[yi * w + xi - 1], sdb[(yi + 1) * w + xi] - sdb[(yi - 1) * w + xi]];
    };
    const reachK = 7 * s;
    for (const lp of traceLoops(r, w, h)) {
      // resample at the stitch spacing
      const m = lp.length / 2;
      let len = 0;
      const cum = new Float32Array(m + 1);
      for (let k = 0; k < m; k++) {
        const k2 = (k + 1) % m;
        len += Math.hypot(lp[k2 * 2] - lp[k * 2], lp[k2 * 2 + 1] - lp[k * 2 + 1]);
        cum[k + 1] = len;
      }
      if (len < 3 * Pc) continue;
      const cntS = Math.floor(len / Pc);
      let seg = 0;
      for (let si = 0; si < cntS; si++) {
        const t = (si / cntS) * len;
        while (cum[seg + 1] < t) seg++;
        const k2 = (seg + 1) % m, f = (t - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]);
        const qx = lp[seg * 2] + (lp[k2 * 2] - lp[seg * 2]) * f, qy = lp[seg * 2 + 1] + (lp[k2 * 2 + 1] - lp[seg * 2 + 1]) * f;
        const [gx, gy] = grad(qx, qy);
        const gl = Math.hypot(gx, gy);
        if (gl < 1e-4) continue;
        const nx = gx / gl, ny = gy / gl; // inward normal
        const tx = ny, ty = -nx; // tangent
        const cx = qx + nx * Wc * 0.5 + (R() * 2 - 1) * P.pj * 1.2, cy = qy + ny * Wc * 0.5 + (R() * 2 - 1) * P.pj * 1.2;
        const ci = Math.min(n - 1, Math.max(0, Math.round(cy) * w + Math.round(cx)));
        if (D[ci] < Wc * P.cmin) continue;
        const tilt = ((P.tilt + (R() * 2 - 1) * P.tiltJ * 1.5) * Math.PI) / 180;
        let ax = nx * Math.cos(tilt) + tx * Math.sin(tilt), ay = ny * Math.cos(tilt) + ty * Math.sin(tilt);
        const al = Math.hypot(ax, ay); ax /= al; ay /= al;
        const top = fill + (peak - fill + P.lift) * (1 - P.topV + 2 * P.topV * R());
        const hl = Wc * P.hl * (1 - P.lenV + 2 * P.lenV * R());
        const hw = P.hw * s * (0.85 + 0.3 * R());
        const RR = Math.ceil(hl) + 2;
        for (let yy = Math.max(0, Math.floor(cy) - RR); yy <= Math.min(h - 1, Math.floor(cy) + RR); yy++)
          for (let xx = Math.max(0, Math.floor(cx) - RR); xx <= Math.min(w - 1, Math.floor(cx) + RR); xx++) {
            const j = yy * w + xx;
            if (!r[j] || D[j] > Wc * 1.05) continue;
            if (Math.hypot(xx - qx, yy - qy) - D[j] > reachK) continue; // belongs to another edge
            const dx = xx - cx, dy = yy - cy;
            const u = (dx * ax + dy * ay) / hl, v = (dx * -ay + dy * ax) / hw;
            const q = 1 - u * u - v * v;
            if (q <= 0) continue;
            const hh = top * Math.pow(Math.sqrt(q), P.pw);
            if (hh > layer[j]) layer[j] = hh;
          }
      }
    }
    for (let j = 0; j < n; j++) if (r[j]) H[j] = layer[j];
  }
  for (let j = 0; j < n; j++) if (lab[j] >= 0) H[j] += PK[j] * P.puck;
  const Hb = blur(H, w, h, P.blur * s);

  // 5. flat thread colours (art colour, ~10% darker for light threads).
  // Knit: every stitch is one yarn colour, the average of the art under it.
  const yarn = new Map<number, number[]>();
  if (cellOf && orig) {
    for (let j = 0; j < n; j++) {
      const k = cellOf[j];
      if (k < 0 || orig[j * 4 + 3] < 128) continue;
      let a = yarn.get(k);
      if (!a) { a = [0, 0, 0, 0]; yarn.set(k, a); }
      a[0] += orig[j * 4]; a[1] += orig[j * 4 + 1]; a[2] += orig[j * 4 + 2]; a[3]++;
    }
  }
  for (let j = 0; j < n; j++) {
    const i = lab[j];
    if (i < 0) { px[j * 4 + 3] = 0; continue; }
    const yk = cellOf ? yarn.get(cellOf[j]) : undefined;
    const c = yk && yk[3] ? [yk[0] / yk[3], yk[1] / yk[3], yk[2] / yk[3]] : cent[i];
    const L = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    // heathered yarn: each fibre a touch lighter or darker (yarn colour, not shading)
    const f = (1 - 0.1 * L) * (heatAt && cellOf && cellOf[j] >= 0 ? 1 + KNIT_HEATHER * (heatAt[j] - 0.5) * 2 : 1);
    px[j * 4] = c[0] * f; px[j * 4 + 1] = c[1] * f; px[j * 4 + 2] = c[2] * f; px[j * 4 + 3] = 255;
  }

  // 6. normal map (canvas layout: the texture flips it, so green uses +dh/dy)
  const nimg = new Uint8ClampedArray(n * 4);
  const k = P.normal * s;
  const at = (x: number, y: number) => Hb[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = ((at(x + 1, y) - at(x - 1, y)) / 2) * k, dy = ((at(x, y + 1) - at(x, y - 1)) / 2) * k;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    nimg[i] = (-dx / l * 0.5 + 0.5) * 255;
    nimg[i + 1] = (dy / l * 0.5 + 0.5) * 255;
    nimg[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    nimg[i + 3] = 255;
  }

  // 7. shade map: how much of the sky each point sees past the raised stitches (half size)
  const aw = Math.ceil(w / 2), ah = Math.ceil(h / 2);
  const Hs = new Float32Array(aw * ah);
  const mmPerPx = 200 / 2048 / s; // reference: 20 cm across 2048 px
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) Hs[y * aw + x] = Hb[Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2)] * 1.5; // height in mm
  const aimg = new Uint8ClampedArray(aw * ah * 4);
  const dirs = 12, radii = [1, 2, 4, 7, 11, 16, 24];
  for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
    const j = y * aw + x, h0 = Hs[j];
    let occ = 0;
    for (let d = 0; d < dirs; d++) {
      const a = (d / dirs) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a);
      let best = 0;
      for (const rr of radii) {
        const xs = Math.round(x + cx * rr * s), ys = Math.round(y + cy * rr * s);
        if (xs < 0 || ys < 0 || xs >= aw || ys >= ah) continue;
        const dist = rr * s * 2 * mmPerPx;
        const t = (Hs[ys * aw + xs] - h0) / dist;
        if (t > best) best = t;
      }
      occ += best / Math.hypot(1, best); // sin of the horizon angle
    }
    const v = Math.max(0, Math.min(1, 1 - occ / dirs)) * 255, i = j * 4;
    aimg[i] = aimg[i + 1] = aimg[i + 2] = v;
    aimg[i + 3] = 255;
  }
  // 8. knit: loose wool hairs for the fuzz layers (half size). Each value is
  // a hair's length: the shells above the knit keep it while their height < length.
  let fz: Uint8ClampedArray | undefined;
  if (cellOf) {
    fz = new Uint8ClampedArray(aw * ah * 4);
    const R2 = rng(11);
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      const j = Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2), i = (y * aw + x) * 4;
      const r = R2(), len = R2();
      const v = cellOf[j] >= 0 && r > 0.965 && Hb[j] > 0.5 ? (0.3 + 0.7 * len) * 255 : 0; // sparse hairs, only on stitch crowns
      fz[i] = fz[i + 1] = fz[i + 2] = fz[i + 3] = v;
    }
  }
  // 9. knit: the height itself (half size) so the surface can really rise
  let hz: Uint8ClampedArray | undefined;
  if (cellOf) {
    hz = new Uint8ClampedArray(aw * ah * 4);
    for (let y = 0; y < ah; y++) for (let x = 0; x < aw; x++) {
      const j = Math.min(h - 1, y * 2) * w + Math.min(w - 1, x * 2), i = (y * aw + x) * 4;
      hz[i] = hz[i + 1] = hz[i + 2] = Math.min(1, Math.max(0, Hb[j])) * 255; hz[i + 3] = 255;
    }
  }
  return { colour: px, normal: nimg, ao: aimg, fuzz: fz, height: hz, w, h, aw, ah };
}

function toCanvas(data: Uint8ClampedArray, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
}

/**
 * Rewrites the sticker canvas as flat thread colours and returns the stitch
 * maps. Runs in a worker so the page never freezes (falls back to the main
 * thread if workers aren't available).
 */
export async function embroideryMaker(canvas: HTMLCanvasElement, knit?: KnitTile | true): Promise<EmbroideryMaps> {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  let out: EmbroideryData;
  try {
    const worker = new Worker(new URL("./embroidery.worker.ts", import.meta.url));
    out = await new Promise<EmbroideryData>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<EmbroideryData>) => resolve(e.data);
      worker.onerror = (e) => reject(e);
      worker.postMessage({ px, w, h, knit }, [px.buffer]);
    }).finally(() => worker.terminate());
  } catch {
    out = buildEmbroidery(ctx.getImageData(0, 0, w, h).data, w, h, knit === true ? makeKnitTile() : knit);
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(out.colour), w, h), 0, 0);
  return { normal: toCanvas(out.normal, w, h), ao: toCanvas(out.ao, out.aw, out.ah), fuzz: out.fuzz ? toCanvas(out.fuzz, out.aw, out.ah) : undefined, height: out.height ? toCanvas(out.height, out.aw, out.ah) : undefined };
}

/** Loads a grey knit height tile (0..1) from an image URL. */
export async function loadKnitTile(src: string): Promise<KnitTile | null> {
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { return null; }
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const hh = new Float32Array(c.width * c.height);
  for (let j = 0; j < hh.length; j++) hh[j] = d[j * 4] / 255;
  return { h: hh, tw: c.width, th: c.height, cols: 32 };
}
