/**
 * A tiny Photoshop-style layer engine. A finish is a stack of layers, each
 * with a blend mode and an opacity, composited onto the sticker the way a
 * PSD mockup would be. Works on ImageData so every blend mode matches
 * Photoshop's maths exactly (Canvas2D's own modes differ for soft light and
 * colour burn, and can't do Levels or relief).
 */

export type BlendMode = "normal" | "multiply" | "screen" | "overlay" | "soft-light" | "color-burn" | "linear-light" | "vivid-light";

export type Layer = {
  /** Same size as the base. A plain colour string fills the whole layer. */
  src: ImageData | string;
  mode: BlendMode;
  /** 0..1, like Photoshop's layer opacity. */
  opacity: number;
};

const blendFns: Record<BlendMode, (b: number, s: number) => number> = {
  normal: (_b, s) => s,
  multiply: (b, s) => b * s,
  screen: (b, s) => b + s - b * s,
  overlay: (b, s) => (b < 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s)),
  "soft-light": (b, s) =>
    s <= 0.5 ? b - (1 - 2 * s) * b * (1 - b) : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b),
  "color-burn": (b, s) => (b >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s)),
  "linear-light": (b, s) => Math.min(1, Math.max(0, b + 2 * s - 1)),
  "vivid-light": (b, s) =>
    s <= 0.5 ? (s <= 0 ? 0 : Math.max(0, 1 - (1 - b) / (2 * s))) : s >= 1 ? 1 : Math.min(1, b / (2 * (1 - s))),
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Composites `layers` onto `base` in place, bottom to top. Alpha of the base is kept. */
export function composite(base: ImageData, layers: Layer[]) {
  const d = base.data;
  for (const layer of layers) {
    if (layer.opacity <= 0) continue;
    const fn = blendFns[layer.mode];
    const solid = typeof layer.src === "string" ? hexToRgb(layer.src) : null;
    const s = typeof layer.src === "string" ? null : layer.src.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const a = layer.opacity * (s ? s[i + 3] / 255 : 1);
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) {
        const b = d[i + c] / 255;
        const sv = (solid ? solid[c] : s![i + c]) / 255;
        d[i + c] = (b + (fn(b, sv) - b) * a) * 255;
      }
    }
  }
  return base;
}

/** Photoshop Levels on a grey value: input black/white points and gamma. */
export function levels(v: number, inBlack: number, inWhite: number, gamma = 1) {
  const t = Math.min(1, Math.max(0, (v - inBlack) / (inWhite - inBlack)));
  return Math.pow(t, 1 / gamma);
}

/** Reads a tiled scan into a w×h grey height map (0..1), scaled by `k`. */
export function tiledHeight(img: HTMLImageElement, w: number, h: number, k: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const pat = ctx.createPattern(img, "repeat")!;
  pat.setTransform(new DOMMatrix().scale(k, k));
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
  return out;
}

/**
 * Lights a height map from one side, like the Emboss / Bevel step in the
 * mockups. Returns two layers: highlights (white where the surface faces the
 * light, for Screen) and shadows (dark where it faces away, for Multiply).
 */
export function relief(height: Float32Array, w: number, h: number, opts: { strength: number; angle?: number }) {
  const ang = ((opts.angle ?? 135) * Math.PI) / 180;
  const lx = Math.cos(ang), ly = -Math.sin(ang);
  const hi = new ImageData(w, h);
  const sh = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : y, y1 = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : x, x1 = x < w - 1 ? x + 1 : x;
      const dx = height[y * w + x1] - height[y * w + x0];
      const dy = height[y1 * w + x] - height[y0 * w + x];
      // Slope towards the light: positive = lit, negative = shaded
      const lit = (dx * lx + dy * ly) * opts.strength;
      const i = (y * w + x) * 4;
      const hv = Math.min(1, Math.max(0, lit)) * 255;
      const sv = (1 - Math.min(1, Math.max(0, -lit))) * 255;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = hv;
      sh.data[i] = sh.data[i + 1] = sh.data[i + 2] = sv;
      hi.data[i + 3] = sh.data[i + 3] = 255;
    }
  }
  return { highlights: hi, shadows: sh };
}
