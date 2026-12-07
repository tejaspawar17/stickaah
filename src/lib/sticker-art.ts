/**
 * The sample sticker, drawn with Canvas 2D so the same art feeds both the
 * flat Artwork window and the 3D texture.
 */
export const STICKER_W = 400;
export const STICKER_H = 340;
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
export const borderUnits = (mm: number) => mm * 2.4;

export function drawSticker(
  canvas: HTMLCanvasElement,
  {
    borderMm,
    scale = 4,
    stamp = false,
  }: { borderMm: number; scale?: number; stamp?: boolean },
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
    ctx.fillStyle = cssVar("--sticker-lime", "#d4ff3a");
    ctx.fillRect(0, 0, STICKER_W, STICKER_H);
    ctx.restore();
    drawArtwork(ctx, paper, false);
    return { pad, scale };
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
