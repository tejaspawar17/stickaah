import * as THREE from "three";

/**
 * Inflate: the sticker becomes a little cushion, as if two layers of cloth
 * were sewn together along the cut line and filled with air.
 *
 * Our own method (no physics engine, nothing copied):
 *  1. Shape of the air: solve the membrane equation (∇²h = -pressure, h = 0
 *     on the seam) over the sticker's outline. That is how a balloon skin
 *     settles: highest in the middle of the widest part, lower in thin arms,
 *     zero at the seam. A coarse-to-fine solve keeps it fast.
 *  2. Rounded shoulders: the square root of that height, so the sides rise
 *     steeply from the seam like a stuffed pillow, not a tent.
 *  3. Seam wrinkles: cloth gathers where it is sewn. For every point we find
 *     the nearest point on the seam and read a wavy noise there, so creases
 *     run straight in from the edge and fade toward the middle.
 *
 * Only two settings reach the user: Puffiness and Seam wrinkles.
 */

export type InflateField = {
  w: number;
  h: number;
  /** 0..1 rounded height */
  dome: Float32Array;
  /** -1..1 crease pattern, already faded away from the seam */
  creases: Float32Array;
};

const RES = 200;

function insideMask(canvas: HTMLCanvasElement) {
  const k = RES / Math.max(canvas.width, canvas.height);
  const w = Math.max(8, Math.round(canvas.width * k));
  const h = Math.max(8, Math.round(canvas.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  // A slight blur fills tiny holes (mesh, perforations) so the air stays in
  x.filter = "blur(1.2px)";
  x.drawImage(canvas, 0, 0, w, h);
  const a = x.getImageData(0, 0, w, h).data;
  const m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = a[i * 4 + 3] > 127 ? 1 : 0;
  return { w, h, m };
}

/** Downsamples a mask by 2 (inside only if all four are inside). */
function halve(m: Uint8Array, w: number, h: number) {
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
  const out = new Uint8Array(hw * hh);
  for (let y = 0; y < hh; y++)
    for (let x = 0; x < hw; x++) {
      let all = 1;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) {
          const sx = Math.min(w - 1, x * 2 + i), sy = Math.min(h - 1, y * 2 + j);
          all &= m[sy * w + sx];
        }
      out[y * hw + x] = all;
    }
  return { m: out, w: hw, h: hh };
}

/** Gauss-Seidel with over-relaxation for ∇²u = -1 inside the mask, u = 0 outside. */
function relax(u: Float32Array, m: Uint8Array, w: number, h: number, iters: number, cell: number) {
  const f = cell * cell; // pressure term scaled to this grid spacing
  for (let it = 0; it < iters; it++)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!m[i]) continue;
        const avg = (u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + f) / 4;
        u[i] += 1.85 * (avg - u[i]);
      }
}

function membrane(m: Uint8Array, w: number, h: number) {
  // Mask pyramid: 200 → 100 → 50 → 25
  const levels = [{ m, w, h }];
  while (levels.length < 4) {
    const l = levels[levels.length - 1];
    levels.push(halve(l.m, l.w, l.h));
  }
  let u: Float32Array | null = null;
  for (let li = levels.length - 1; li >= 0; li--) {
    const L = levels[li];
    const cell = 2 ** li;
    const next = new Float32Array(L.w * L.h);
    if (u) {
      // Warm start: bilinear upsample of the coarser answer
      const P = levels[li + 1];
      for (let y = 0; y < L.h; y++)
        for (let x = 0; x < L.w; x++) {
          if (!L.m[y * L.w + x]) continue;
          const sx = Math.min(P.w - 1.001, x / 2), sy = Math.min(P.h - 1.001, y / 2);
          const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
          const a = u[y0 * P.w + x0] + (u[y0 * P.w + x0 + 1] - u[y0 * P.w + x0]) * fx;
          const b = u[(y0 + 1) * P.w + x0] + (u[(y0 + 1) * P.w + x0 + 1] - u[(y0 + 1) * P.w + x0]) * fx;
          next[y * L.w + x] = a + (b - a) * fy;
        }
    }
    relax(next, L.m, L.w, L.h, li === levels.length - 1 ? 400 : 90, cell);
    u = next;
  }
  return u!;
}

/**
 * Nearest seam point for every pixel (two-pass propagation, the classic
 * "dead reckoning" distance transform). Returns the seam point coordinates
 * and the distance to it.
 */
function nearestSeam(m: Uint8Array, w: number, h: number) {
  const nx = new Float32Array(w * h).fill(-1);
  const ny = new Float32Array(w * h).fill(-1);
  const d = new Float32Array(w * h).fill(Infinity);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!m[i]) continue;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !m[i - 1] || !m[i + 1] || !m[i - w] || !m[i + w];
      if (edge) {
        nx[i] = x;
        ny[i] = y;
        d[i] = 0;
      }
    }
  const visit = (x: number, y: number, dx: number, dy: number) => {
    const sx = x + dx, sy = y + dy;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
    const j = sy * w + sx;
    if (nx[j] < 0) return;
    const i = y * w + x;
    const dist = Math.hypot(x - nx[j], y - ny[j]);
    if (dist < d[i]) {
      d[i] = dist;
      nx[i] = nx[j];
      ny[i] = ny[j];
    }
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      visit(x, y, -1, 0);
      visit(x, y, 0, -1);
      visit(x, y, -1, -1);
      visit(x, y, 1, -1);
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      if (!m[y * w + x]) continue;
      visit(x, y, 1, 0);
      visit(x, y, 0, 1);
      visit(x, y, 1, 1);
      visit(x, y, -1, 1);
    }
  return { nx, ny, d };
}

/** Smooth wavy noise from a few sine waves at odd angles: no grid, no seams. */
function wave(x: number, y: number, f: number) {
  return (
    Math.sin(x * f + Math.sin(y * f * 0.37) * 2.1) * 0.5 +
    Math.sin(y * f * 1.13 - x * f * 0.41 + 1.7) * 0.35 +
    Math.sin((x + y) * f * 2.3 + 4.2) * 0.15
  );
}

export function inflateField(canvas: HTMLCanvasElement): InflateField {
  const { w, h, m } = insideMask(canvas);
  const u = membrane(m, w, h);
  let max = 0;
  for (let i = 0; i < u.length; i++) max = Math.max(max, u[i]);
  const dome = new Float32Array(w * h);
  for (let i = 0; i < u.length; i++) dome[i] = m[i] && max > 0 ? Math.sqrt(Math.max(0, u[i]) / max) : 0;

  // Creases: band about 9% of the sticker wide along the seam
  const { nx, ny, d } = nearestSeam(m, w, h);
  const band = Math.max(w, h) * 0.09;
  const freq = (Math.PI * 2) / (Math.max(w, h) * 0.035);
  const creases = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || nx[i] < 0) continue;
    const t = d[i] / band;
    if (t >= 1) continue;
    // Gathered cloth: sharp valleys, soft ridges; strongest just inside the seam
    const n = wave(nx[i], ny[i], freq);
    const fade = (1 - t) * (1 - t) * Math.min(1, d[i] / 1.5);
    creases[i] = (n < 0 ? -Math.pow(-n, 0.7) : n * 0.6) * fade;
  }
  return { w, h, dome, creases };
}

function sample(f: Float32Array, w: number, h: number, u: number, v: number) {
  const x = Math.min(w - 1.001, Math.max(0, u * (w - 1)));
  const y = Math.min(h - 1.001, Math.max(0, v * (h - 1)));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const a = f[y0 * w + x0] + (f[y0 * w + x0 + 1] - f[y0 * w + x0]) * fx;
  const b = f[(y0 + 1) * w + x0] + (f[(y0 + 1) * w + x0 + 1] - f[(y0 + 1) * w + x0]) * fx;
  return a + (b - a) * fy;
}

/**
 * The cushion's front (or back, when `back` is set) as a mesh the size of
 * the sticker. `puff` and `wrinkles` are the two sliders, 0..1.
 */
export function inflateGeometry(
  width: number,
  height: number,
  field: InflateField,
  puff: number,
  wrinkles: number,
  back = false,
) {
  const sx = 220;
  const sy = Math.max(8, Math.round(sx * (height / width)));
  const g = new THREE.PlaneGeometry(width, height, sx, sy);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // At full puff the cushion is about a third as tall as it is wide
  const lift = puff * Math.min(width, height) * 0.32;
  const crease = lift * 0.26 * wrinkles;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    const dome = sample(field.dome, field.w, field.h, u, v);
    const c = sample(field.creases, field.w, field.h, u, v);
    const z = dome * lift + c * crease * (0.4 + 0.6 * dome);
    // The back is the same cushion, a little flatter, facing away
    pos.setZ(i, back ? -z * 0.55 : z);
  }
  g.computeVertexNormals();
  return g;
}
