/**
 * Outlines of a mask, and a texture strip bent along them, the way a
 * Photoshop pattern stroke or an embroidery machine's satin column follows
 * an edge.
 */

/** Closed outlines of a 0/1 mask (marching squares), as flat [x, y, ...] loops. */
export function traceLoops(mask: Uint8Array, w: number, h: number): Float32Array[] {
  const W = w + 2;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x]);
  // Edge ids on the (w+2) x (h+2) cell grid; cells start at -1
  const hId = (x: number, y: number) => ((y + 1) * (W + 1) + (x + 1)) * 2;
  const vId = (x: number, y: number) => ((y + 1) * (W + 1) + (x + 1)) * 2 + 1;
  const links = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    const la = links.get(a);
    if (la) la.push(b); else links.set(a, [b]);
    const lb = links.get(b);
    if (lb) lb.push(a); else links.set(b, [a]);
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const c = (at(x, y) << 3) | (at(x + 1, y) << 2) | (at(x + 1, y + 1) << 1) | at(x, y + 1);
      if (c === 0 || c === 15) continue;
      const T = hId(x, y), B = hId(x, y + 1), L = vId(x, y), R = vId(x + 1, y);
      switch (c) {
        case 1: case 14: link(L, B); break;
        case 2: case 13: link(B, R); break;
        case 3: case 12: link(L, R); break;
        case 4: case 11: link(T, R); break;
        case 6: case 9: link(T, B); break;
        case 7: case 8: link(T, L); break;
        case 5: link(T, R); link(L, B); break;
        case 10: link(T, L); link(B, R); break;
      }
    }
  }
  const pos = (id: number) => {
    const e = id >> 1;
    const gx = (e % (W + 1)) - 1;
    const gy = Math.floor(e / (W + 1)) - 1;
    return id & 1 ? [gx, gy + 0.5] : [gx + 0.5, gy];
  };
  const seen = new Set<number>();
  const loops: Float32Array[] = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const pts: number[] = [];
    let prev = -1, cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      const [px, py] = pos(cur);
      pts.push(px + 0.5, py + 0.5);
      const n = links.get(cur)!;
      const next = n[0] !== prev ? n[0] : n[1];
      prev = cur;
      cur = next;
      if (cur === undefined) break;
    }
    if (pts.length >= 16) loops.push(smoothLoop(pts, 2));
  }
  return loops;
}

/** Resamples a loop every `step` px and smooths away the pixel staircase. */
function smoothLoop(pts: number[], step: number) {
  const n = pts.length / 2;
  const out: number[] = [];
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const x0 = pts[i * 2], y0 = pts[i * 2 + 1];
    const x1 = pts[((i + 1) % n) * 2], y1 = pts[((i + 1) % n) * 2 + 1];
    const l = Math.hypot(x1 - x0, y1 - y0);
    let t = carry;
    while (t < l) {
      out.push(x0 + ((x1 - x0) * t) / l, y0 + ((y1 - y0) * t) / l);
      t += step;
    }
    carry = t - l;
  }
  const m = out.length / 2;
  const res = new Float32Array(out.length);
  const r = 3;
  for (let i = 0; i < m; i++) {
    let sx = 0, sy = 0;
    for (let k = -r; k <= r; k++) {
      const j = (i + k + m) % m;
      sx += out[j * 2];
      sy += out[j * 2 + 1];
    }
    res[i * 2] = sx / (2 * r + 1);
    res[i * 2 + 1] = sy / (2 * r + 1);
  }
  return res;
}

/**
 * Draws `strip` (a column of stitches, its top row at the edge) along every
 * loop, `width` px into the shape (`density` > 1 packs the threads tighter), as grey into `ctx` (which should start
 * black). Overlaps keep the lighter value, so the column never darkens
 * where it bends.
 */
export function strokeStrip(
  ctx: CanvasRenderingContext2D,
  loops: Float32Array[],
  mask: Uint8Array,
  w: number,
  strip: HTMLImageElement,
  width: number,
  phase = 0,
  density = 1,
) {
  const k = strip.height / width; // strip px per canvas px
  const ku = k * density; // along the edge: >1 packs more threads in
  const usable = strip.width - Math.ceil(ku * 8) - 2;
  ctx.save();
  ctx.globalCompositeOperation = "lighten";
  ctx.imageSmoothingQuality = "high";
  for (const loop of loops) {
    const m = loop.length / 2;
    // Which side is inside: test a few points
    let votes = 0;
    for (let i = 0; i < m; i += Math.max(1, Math.floor(m / 24))) {
      const x0 = loop[i * 2], y0 = loop[i * 2 + 1];
      const x1 = loop[((i + 1) % m) * 2], y1 = loop[((i + 1) % m) * 2 + 1];
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
      const tx = Math.round(x0 + nx * 3), ty = Math.round(y0 + ny * 3);
      votes += mask[ty * w + tx] ? 1 : -1;
    }
    const side = votes >= 0 ? 1 : -1;
    let s = phase;
    for (let i = 0; i < m; i++) {
      const x0 = loop[i * 2], y0 = loop[i * 2 + 1];
      const x1 = loop[((i + 1) % m) * 2], y1 = loop[((i + 1) % m) * 2 + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      if (l < 1e-3) continue;
      const tx = (x1 - x0) / l, ty = (y1 - y0) / l;
      const nx = -ty * side, ny = tx * side;
      const sx = (s * ku) % usable;
      const len = l + 1.2; // a little overlap so bends leave no seams
      ctx.setTransform(tx, ty, nx, ny, x0, y0);
      ctx.drawImage(strip, sx, 0, len * ku, strip.height, 0, -0.5, len, width + 0.5);
      s += l;
    }
  }
  ctx.restore();
}
