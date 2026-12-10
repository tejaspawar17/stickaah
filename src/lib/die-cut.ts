/**
 * Smooth die-cut outline, built like a print shop's cut line:
 * 1. Offset: every point of the outline sits the same true distance
 *    (Euclidean distance transform) from the art, so the border width is even.
 * 2. Arc fill (morphological closing): notches and gaps narrower than the
 *    arc radius fill with round arcs instead of following every bump.
 * 3. Smooth curve: the traced outline is resampled and smoothed (Taubin,
 *    which doesn't shrink the shape), so wobbles that roughly follow a curve
 *    become one even arc.
 * The result is a vector path in sticker units, used for the white border,
 * the dashed cut line and the SVG cut file.
 */

export type Pt = { x: number; y: number };

const INF = 1e20;

/** 1D squared distance transform (Felzenszwalb & Huttenlocher). */
function dt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Distance (in cells) from each cell to the nearest cell where `seed` is 1. */
function distance(seed: Uint8Array, w: number, h: number): Float32Array {
  const n = Math.max(w, h);
  const f = new Float32Array(n), d = new Float32Array(n), z = new Float32Array(n + 1);
  const v = new Int32Array(n);
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = seed[i] ? 0 : INF;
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

/** Outer boundary of every blob bigger than minArea (Moore neighbour tracing). */
function traceOuter(mask: Uint8Array, w: number, h: number, minArea: number): Pt[][] {
  const label = new Int32Array(w * h);
  const loops: Pt[][] = [];
  const dx = [1, 1, 0, -1, -1, -1, 0, 1], dy = [0, 1, 1, 1, 0, -1, -1, -1];
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i] || label[i]) continue;
      // flood fill to label the blob and measure it
      const id = next++;
      const stack = [i];
      label[i] = id;
      let area = 0;
      while (stack.length) {
        const j = stack.pop()!;
        area++;
        const jx = j % w, jy = (j - jx) / w;
        for (let k = 0; k < 8; k += 2) {
          const nx = jx + dx[k], ny = jy + dy[k];
          if (at(nx, ny) && !label[ny * w + nx]) {
            label[ny * w + nx] = id;
            stack.push(ny * w + nx);
          }
        }
      }
      if (area < minArea) continue;
      // (x, y) is the top-left cell of this blob: walk its outer edge clockwise
      const loop: Pt[] = [];
      let cx = x, cy = y, dir = 7;
      const sx = x, sy = y;
      let guard = 0;
      do {
        loop.push({ x: cx + 0.5, y: cy + 0.5 });
        let found = false;
        for (let t = 0; t < 8; t++) {
          const nd = (dir + 6 + t) % 8; // start looking just left of the way we came
          const nx = cx + dx[nd], ny = cy + dy[nd];
          if (at(nx, ny)) {
            cx = nx;
            cy = ny;
            dir = nd;
            found = true;
            break;
          }
        }
        if (!found) break;
      } while ((cx !== sx || cy !== sy) && ++guard < w * h);
      if (loop.length > 8) loops.push(loop);
    }
  }
  return loops;
}

/** Evenly spaced points along a closed polyline. */
function resample(loop: Pt[], step: number): Pt[] {
  const out: Pt[] = [];
  let carry = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let t = carry;
    while (t < len) {
      out.push({ x: a.x + ((b.x - a.x) * t) / len, y: a.y + ((b.y - a.y) * t) / len });
      t += step;
    }
    carry = t - len;
  }
  return out;
}

/** Taubin smoothing: a Laplacian step in, a slightly bigger step out. No shrinking. */
function taubin(p: Pt[], passes: number) {
  const n = p.length;
  const tmp: Pt[] = p.map((q) => ({ ...q }));
  const step = (k: number) => {
    for (let i = 0; i < n; i++) {
      const a = p[(i - 1 + n) % n], b = p[(i + 1) % n];
      tmp[i].x = p[i].x + k * ((a.x + b.x) / 2 - p[i].x);
      tmp[i].y = p[i].y + k * ((a.y + b.y) / 2 - p[i].y);
    }
    for (let i = 0; i < n; i++) {
      p[i].x = tmp[i].x;
      p[i].y = tmp[i].y;
    }
  };
  for (let i = 0; i < passes; i++) {
    step(0.5);
    step(-0.53);
  }
}

/**
 * Smooth die-cut outline around an art silhouette.
 * @param alpha  silhouette alpha (0-255), `w` x `h` cells
 * @param cell   size of one cell in output units
 * @param border border width in output units
 * @param smooth 0 = follow the art (still even width), 1 = pebble-smooth
 */
export function dieCutOutline(
  alpha: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  { cell, border, smooth }: { cell: number; border: number; smooth: number },
): Pt[][] {
  const art = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) art[i] = alpha[i] > 100 ? 1 : 0;
  const B = border / cell;
  // Arc radius: how wide a gap gets bridged by a round arc
  const R = B * (0.25 + 3.5 * smooth);
  const out = distance(art, w, h);
  const grown = new Uint8Array(w * h);
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grown[i] = out[i] <= B + R ? 1 : 0;
    outside[i] = 1 - grown[i];
  }
  const toEdge = distance(outside, w, h);
  const shape = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) shape[i] = toEdge[i] > R ? 1 : 0;

  const loops = traceOuter(shape, w, h, Math.PI * B * B);
  // Smoothing strength grows with the border width and the slider. Taubin
  // only removes wiggles shorter than ~20 samples, so the sample spacing
  // sets how long a wobble gets ironed out into one arc.
  const sigma = B * (0.12 + 0.9 * smooth);
  const spacing = Math.max(1, sigma / 2);
  return loops.map((loop) => {
    const p = resample(resample(loop, 1), spacing);
    taubin(p, 40);
    return p.map((q) => ({ x: q.x * cell, y: q.y * cell }));
  });
}

/** Closed smooth Path2D through the outline points (quadratic curves via midpoints). */
export function outlinePath(loops: Pt[][], ox = 0, oy = 0, k = 1): Path2D {
  const path = new Path2D();
  for (const p of loops) {
    const n = p.length;
    const m = (i: number) => ({ x: ((p[i % n].x + p[(i + 1) % n].x) / 2 + ox) * k, y: ((p[i % n].y + p[(i + 1) % n].y) / 2 + oy) * k });
    const s = m(0);
    path.moveTo(s.x, s.y);
    for (let i = 1; i <= n; i++) {
      const c = p[i % n], e = m(i);
      path.quadraticCurveTo((c.x + ox) * k, (c.y + oy) * k, e.x, e.y);
    }
    path.closePath();
  }
  return path;
}

/** The same outline as SVG path data. */
export function outlineSvgD(loops: Pt[][], ox = 0, oy = 0): string {
  const f = (v: number) => v.toFixed(2);
  return loops
    .map((p) => {
      const n = p.length;
      const mid = (i: number) => [(p[i % n].x + p[(i + 1) % n].x) / 2 + ox, (p[i % n].y + p[(i + 1) % n].y) / 2 + oy];
      const [sx, sy] = mid(0);
      let d = `M${f(sx)} ${f(sy)}`;
      for (let i = 1; i <= n; i++) {
        const [ex, ey] = mid(i);
        d += `Q${f(p[i % n].x + ox)} ${f(p[i % n].y + oy)} ${f(ex)} ${f(ey)}`;
      }
      return d + "Z";
    })
    .join("");
}

/**
 * Cut-line SVG for cutters (Cricut, Silhouette) and print shops, in real
 * millimetres. `unitsPerMm` converts sticker units to mm.
 */
export function cutLineSvg(loops: Pt[][], unitsPerMm: number, marginMm = 2): string {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (const p of l) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const m = marginMm * unitsPerMm;
  const vw = x1 - x0 + m * 2, vh = y1 - y0 + m * 2;
  const mm = (v: number) => (v / unitsPerMm).toFixed(2);
  const d = outlineSvgD(loops, m - x0, m - y0);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${mm(vw)}mm" height="${mm(vh)}mm" viewBox="0 0 ${vw.toFixed(2)} ${vh.toFixed(2)}">
  <title>Stickaah cut line</title>
  <path id="CutContour" d="${d}" fill="none" stroke="#ff00ff" stroke-width="${(0.25 * unitsPerMm).toFixed(3)}"/>
</svg>
`;
}
