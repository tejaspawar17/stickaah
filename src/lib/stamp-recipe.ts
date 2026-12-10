/**
 * Postage stamp finish, rebuilt 10 Dec from Tejas's two references (ideas
 * only, nothing copied): a vertical stamp with a perforated white edge, the
 * art printed in one of four print styles, and a round cancellation postmark
 * over one corner. The perforated paper edge is the stamp's border.
 */

export const STAMP_STYLES = ["engraved", "halftone", "riso", "screen"] as const;
export type StampStyle = (typeof STAMP_STYLES)[number];
export const STAMP_STYLE_LABEL: Record<StampStyle, string> = {
  engraved: "Engraved",
  halftone: "Halftone",
  riso: "Riso",
  screen: "Screen print",
};

// Stamp size in sticker units (portrait, about 4:5)
const SW = 300, SH = 376, PAD = 30;
const PAPER = "#f7f4ec";

type Rect = { x: number; y: number; w: number; h: number };

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

/**
 * Draws the stamp into the sticker canvas (resizing it to portrait).
 * Returns where the printed window is, in canvas pixels.
 */
export function drawStamp(
  canvas: HTMLCanvasElement,
  { art, style, scale = 3 }: { art: HTMLImageElement | null; style: StampStyle; scale?: number },
) {
  canvas.width = (SW + PAD * 2) * scale;
  canvas.height = (SH + PAD * 2) * scale;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(scale, 0, 0, scale, PAD * scale, PAD * scale);
  ctx.clearRect(-PAD, -PAD, SW + PAD * 2, SH + PAD * 2);

  // Paper with perforation bites: holes sit on the edge, evenly spaced
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SW, SH);
  ctx.globalCompositeOperation = "destination-out";
  const r = 6.2;
  const nx = 13, ny = Math.round((nx * SH) / SW);
  ctx.beginPath();
  for (let i = 0; i <= nx; i++) {
    const x = (i * SW) / nx;
    ctx.moveTo(x + r, 0); ctx.arc(x, 0, r, 0, Math.PI * 2);
    ctx.moveTo(x + r, SH); ctx.arc(x, SH, r, 0, Math.PI * 2);
  }
  for (let j = 0; j <= ny; j++) {
    const y = (j * SH) / ny;
    ctx.moveTo(r, y); ctx.arc(0, y, r, 0, Math.PI * 2);
    ctx.moveTo(SW + r, y); ctx.arc(SW, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  // Printed window
  const m = 20;
  const win: Rect = { x: m, y: m, w: SW - m * 2, h: SH - m * 2 };
  const px: Rect = {
    x: Math.round((win.x + PAD) * scale),
    y: Math.round((win.y + PAD) * scale),
    w: Math.round(win.w * scale),
    h: Math.round(win.h * scale),
  };
  printWindow(canvas, px, art, style);

  ctx.setTransform(scale, 0, 0, scale, PAD * scale, PAD * scale);
  if (style === "engraved") captions(ctx, win);
  postmark(canvas, scale);
  return { pad: PAD, scale, window: px };
}

/** The art, fitted into the window, as RGBA over transparent. */
function artPixels(art: HTMLImageElement | null, w: number, h: number, inset = 0.08) {
  const c = canvasOf(w, h);
  const x = c.getContext("2d", { willReadFrequently: true })!;
  if (art) {
    const iw = w * (1 - inset * 2), ih = h * (1 - inset * 2);
    const k = Math.min(iw / art.width, ih / art.height);
    const aw = art.width * k, ah = art.height * k;
    x.drawImage(art, (w - aw) / 2, (h - ah) / 2 + h * 0.03, aw, ah);
  }
  return x.getImageData(0, 0, w, h).data;
}

function printWindow(canvas: HTMLCanvasElement, r: Rect, art: HTMLImageElement | null, style: StampStyle) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(r.x, r.y, r.w, r.h);
  const out = img.data;
  const a = artPixels(art, r.w, r.h, style === "engraved" ? 0.02 : 0.1);
  const [pr, pg, pb] = hex(PAPER);
  const n = r.w * r.h;
  // Art over paper, as luminance and colour
  const lum = new Float32Array(n);
  const col = new Float32Array(n * 3);
  const alpha = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const i = j * 4, t = a[i + 3] / 255;
    const R = a[i] * t + pr * (1 - t), G = a[i + 1] * t + pg * (1 - t), B = a[i + 2] * t + pb * (1 - t);
    col[j * 3] = R; col[j * 3 + 1] = G; col[j * 3 + 2] = B;
    lum[j] = (R * 0.3 + G * 0.59 + B * 0.11) / 255;
    alpha[j] = t;
  }
  const put = (j: number, R: number, G: number, B: number) => {
    const i = j * 4;
    out[i] = R; out[i + 1] = G; out[i + 2] = B; out[i + 3] = 255;
  };
  const W = r.w, H = r.h;

  if (style === "engraved") {
    // One ink, wavy engraved lines: line weight follows the tone, and the
    // lines bend a little with it, like a line engraving or flexo plate
    const [ir, ig, ib] = hex("#1f45b5");
    const pitch = W / 70;
    for (let y = 0, j = 0; y < H; y++) {
      for (let x = 0; x < W; x++, j++) {
        const u = x / W, v = y / H;
        const dark = Math.pow(1 - lum[j], 0.8);
        const wave = Math.sin(u * 9.0 + v * 4.0) * 0.045 + Math.sin(u * 23.0 - v * 7.0) * 0.012 + Math.sin(v * 13 + u * 3) * 0.02;
        const c = (v + wave + dark * 0.018) * H / pitch;
        const d = Math.abs((c - Math.floor(c)) - 0.5) * 2; // 0 at the line's centre
        const weight = Math.min(0.92, 0.12 + dark * 0.95);
        const edge = 1.2 / pitch;
        const ink = Math.min(1, Math.max(0, (weight - d) / edge + 0.5));
        put(j, pr + (ir - pr) * ink, pg + (ig - pg) * ink, pb + (ib - pb) * ink);
      }
    }
  } else if (style === "halftone") {
    // Art in its own colours on a flat ink field, screened like process
    // print: cyan, magenta and yellow dots at their own angles
    const [br, bg, bb] = hex("#2f4fe0");
    const pitch = W / 90, k = (2 * Math.PI) / pitch;
    const angles = [15, 75, 0].map((d) => (d * Math.PI) / 180);
    const cs = angles.map(Math.cos), sn = angles.map(Math.sin);
    for (let y = 0, j = 0; y < H; y++) {
      for (let x = 0; x < W; x++, j++) {
        const t = alpha[j];
        const rgb = [
          col[j * 3] * t + br * (1 - t),
          col[j * 3 + 1] * t + bg * (1 - t),
          col[j * 3 + 2] * t + bb * (1 - t),
        ];
        const o = [pr, pg, pb];
        for (let ch = 0; ch < 3; ch++) {
          const ink = 1 - rgb[ch] / 255; // cyan, magenta, yellow coverage
          const u = (x * cs[ch] + y * sn[ch]) * k, v = (y * cs[ch] - x * sn[ch]) * k;
          const sc = (Math.cos(u) + Math.cos(v)) * 0.25 + 0.5;
          const cover = Math.min(1, Math.max(0, (ink - (1 - sc)) * pitch * 0.6 + 0.5));
          o[ch] *= 1 - cover * 0.95;
        }
        put(j, o[0], o[1], o[2]);
      }
    }
  } else if (style === "riso") {
    // Two spot inks, blue for the darks and fluoro pink for the warm mids,
    // grainy and slightly off register
    // Second ink: the riso colour closest to the art's own main colour
    const blue = hex("#0a5ec2");
    let sr = 0, sg = 0, sb = 0, sw = 0;
    for (let j = 0; j < n; j++) {
      const R = col[j * 3], G = col[j * 3 + 1], B = col[j * 3 + 2];
      const sat = (Math.max(R, G, B) - Math.min(R, G, B)) / 255;
      const w = sat * alpha[j];
      sr += R * w; sg += G * w; sb += B * w; sw += w;
    }
    const mean = sw ? [sr / sw, sg / sw, sb / sw] : [255, 80, 160];
    const RISO = ["#ffe800", "#ff6c2f", "#ff48b0", "#00a95c", "#9d7ad2"].map(hex);
    const pink = RISO.reduce((best, c) =>
      (c[0] - mean[0]) ** 2 + (c[1] - mean[1]) ** 2 + (c[2] - mean[2]) ** 2 <
      (best[0] - mean[0]) ** 2 + (best[1] - mean[1]) ** 2 + (best[2] - mean[2]) ** 2 ? c : best);
    const off = Math.round(W / 150);
    for (let y = 0, j = 0; y < H; y++) {
      for (let x = 0; x < W; x++, j++) {
        const jj = Math.min(n - 1, j + off + off * W);
        const darkA = Math.pow(1 - lum[j], 1.2) * 1.15;
        const R = col[jj * 3], G = col[jj * 3 + 1], B = col[jj * 3 + 2];
        const R2 = R / 255, G2 = G / 255, B2 = B / 255;
        const warm = (Math.max(R2, G2, B2) - Math.min(R2, G2, B2) + 0.25) * alpha[jj];
        const g1 = Math.random(), g2 = Math.random();
        const inkA = darkA > g1 * 0.9 + 0.05 ? 0.92 : 0;
        const inkB = warm * 1.1 > g2 * 0.9 + 0.08 ? 0.85 : 0;
        let r0 = pr, g0 = pg, b0 = pb;
        // Inks multiply where they overlap
        r0 *= 1 - inkA * (1 - blue[0] / 255); g0 *= 1 - inkA * (1 - blue[1] / 255); b0 *= 1 - inkA * (1 - blue[2] / 255);
        r0 *= 1 - inkB * (1 - pink[0] / 255); g0 *= 1 - inkB * (1 - pink[1] / 255); b0 *= 1 - inkB * (1 - pink[2] / 255);
        put(j, r0, g0, b0);
      }
    }
  } else {
    // Screen print: flat posterised colours on an ink field, with ink texture
    const [br, bg, bb] = hex("#2f4fe0");
    const steps = 4;
    for (let y = 0, j = 0; y < H; y++) {
      for (let x = 0; x < W; x++, j++) {
        const t = alpha[j] > 0.5 ? 1 : 0;
        const q = (v: number) => Math.round((v / 255) * (steps - 1)) / (steps - 1) * 255;
        let R = t ? q(col[j * 3]) : br, G = t ? q(col[j * 3 + 1]) : bg, B = t ? q(col[j * 3 + 2]) : bb;
        // Uneven ink: a few pinholes and a soft mottle
        const pin = Math.random() < 0.012;
        const mottle = 0.94 + Math.random() * 0.06;
        if (pin) { R = pr; G = pg; B = pb; }
        put(j, R * mottle, G * mottle, B * mottle);
      }
    }
  }
  ctx.putImageData(img, r.x, r.y);
}

function captions(ctx: CanvasRenderingContext2D, win: Rect) {
  ctx.save();
  ctx.fillStyle = "#1f45b5";
  ctx.font = `600 15px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "left";
  ctx.fillText("STICKAAH", win.x + 10, win.y + 22);
  ctx.font = `400 8px Georgia, "Times New Roman", serif`;
  ctx.fillText("PEEL · STICK · BOMB", win.x + 10, win.y + 33);
  ctx.textAlign = "right";
  ctx.font = `400 26px Georgia, "Times New Roman", serif`;
  ctx.fillText("2026", win.x + win.w - 10, win.y + 30);
  ctx.restore();
}

/** Round cancellation postmark over the bottom-right corner, in dark ink. */
function postmark(canvas: HTMLCanvasElement, scale: number) {
  const W = canvas.width, H = canvas.height;
  const c = canvasOf(W, H);
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.setTransform(scale, 0, 0, scale, PAD * scale, PAD * scale);
  const cx = SW - 74, cy = SH - 72, R = 56;
  x.strokeStyle = x.fillStyle = "#14182a";
  x.lineWidth = 2.6;
  x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 1.6;
  x.beginPath(); x.arc(cx, cy, R - 21, 0, Math.PI * 2); x.stroke();
  // Text around the ring
  const ring = (text: string, start: number, flip: boolean) => {
    x.font = `700 10.5px "Courier New", monospace`;
    const step = 0.155;
    for (let i = 0; i < text.length; i++) {
      const a = start + (flip ? -1 : 1) * i * step;
      x.save();
      x.translate(cx + Math.cos(a) * (R - 11), cy + Math.sin(a) * (R - 11));
      x.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2));
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text[i], 0, 0);
      x.restore();
    }
  };
  ring("STICKAAH POST", -Math.PI / 2 - 0.155 * 6, false);
  ring("PEEL & STICK", Math.PI / 2 + 0.155 * 5.5, true);
  x.beginPath(); x.arc(cx - R + 11, cy, 2.6, 0, Math.PI * 2); x.fill();
  x.beginPath(); x.arc(cx + R - 11, cy, 2.6, 0, Math.PI * 2); x.fill();
  x.save();
  x.translate(cx, cy);
  x.rotate(-0.22);
  x.textAlign = "center";
  x.font = `italic 700 15px Georgia, serif`;
  x.fillText("stickaah", 0, -2);
  x.font = `700 11px "Courier New", monospace`;
  x.fillText("10.12.26", 0, 13);
  x.restore();
  // Rubber-stamp wear: knock out speckles and a few patchy areas
  const img = x.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let i = y * W * 4, e = i + W * 4; i < e; i += 4) {
      if (!d[i + 3]) continue;
      const px = (i / 4) % W;
      const patch = Math.sin(px * 0.021 + y * 0.013) * Math.sin(px * 0.007 - y * 0.017);
      if (Math.random() < 0.22 || patch > 0.55) d[i + 3] = 0;
      else d[i + 3] *= 0.88;
    }
  }
  x.putImageData(img, 0, 0);
  // Only on the stamp itself
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = 0.9;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
}
