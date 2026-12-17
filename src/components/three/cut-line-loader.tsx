"use client";

/**
 * The sticker loader (Tejas picked "A: cut line with progress", 17 Dec):
 * while a finish builds, the sticker dims and a lime line traces its real
 * die-cut outline, like a plotter cutting it. The line's length is the
 * build's progress. When the build ends the line closes, then the dim and
 * the line fade out over the new finish.
 */
import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { traceLoops } from "@/lib/contour";
import { loaderLevel, shownProgress, useBuild } from "@/lib/build-status";

const LIME = "#d4ff3a";

/** The sticker's outer outline from the canvas alpha, as 0-1 coordinates (y down), starting top-left. */
export function stickerOutline(canvas: HTMLCanvasElement): Float32Array | null {
  const step = 4;
  const w = Math.ceil(canvas.width / step), h = Math.ceil(canvas.height / step);
  if (!w || !h) return null;
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  const loops = traceLoops(mask, w, h);
  let best: Float32Array | null = null;
  for (const l of loops) if (!best || l.length > best.length) best = l;
  if (!best || best.length < 12) return null;
  // Start the cut at the top-left-most point, like a plotter would
  const n = best.length / 2;
  let start = 0, score = Infinity;
  for (let i = 0; i < n; i++) {
    const s = best[i * 2] + best[i * 2 + 1] * 1.5;
    if (s < score) { score = s; start = i; }
  }
  const out = new Float32Array(best.length + 2);
  for (let i = 0; i <= n; i++) {
    const k = (start + i) % n;
    out[i * 2] = best[k * 2] / w;
    out[i * 2 + 1] = best[k * 2 + 1] / h;
  }
  return out;
}

export function CutLineLoader({ outline, w, h, texture }: { outline: Float32Array | null; w: number; h: number; texture: THREE.Texture }) {
  const points = React.useMemo(() => {
    if (!outline) return null;
    const pts: [number, number, number][] = [];
    for (let i = 0; i < outline.length; i += 2) pts.push([(outline[i] - 0.5) * w, (0.5 - outline[i + 1]) * h, 0.04]);
    return pts;
  }, [outline, w, h]);
  const length = React.useMemo(() => {
    if (!points) return 1;
    let l = 0;
    for (let i = 1; i < points.length; i++) l += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    return l || 1;
  }, [points]);

  const group = React.useRef<THREE.Group>(null);
  const dim = React.useRef<THREE.MeshBasicMaterial>(null);
  const core = React.useRef<{ material: THREE.Material & { dashSize: number; gapSize: number; opacity: number } }>(null);
  const glow = React.useRef<{ material: THREE.Material & { dashSize: number; gapSize: number; opacity: number } }>(null);
  const track = React.useRef<{ material: THREE.Material & { opacity: number } }>(null);
  const st = React.useRef({ shown: 0, fade: 0, buildId: -1, visible: false });
  const reduced = React.useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  useFrame((_, dt) => {
    const s = useBuild.getState();
    const r = st.current;
    const now = performance.now();
    if (s.id !== r.buildId) {
      // A new build: start the line from nothing (keep the dim if it is showing)
      r.buildId = s.id;
      r.shown = 0;
      r.visible = false;
    }
    if (s.active && loaderLevel(s, now) === "full") r.visible = true;
    const target = r.visible ? shownProgress(s, now) : 0;
    r.shown = reduced ? target : THREE.MathUtils.damp(r.shown, target, s.active ? 6 : 10, dt);
    // Fade in while building; fade out once the line has closed
    const want = r.visible && (s.active || r.shown < 0.985) ? 1 : 0;
    r.fade = reduced ? want : THREE.MathUtils.damp(r.fade, want, want ? 8 : 5, dt);
    if (group.current) group.current.visible = r.fade > 0.005;
    if (dim.current) dim.current.opacity = 0.55 * r.fade;
    const dash = Math.max(1e-4, length * r.shown);
    for (const [ref, a] of [[core, 1], [glow, 0.35]] as const) {
      const m = ref.current?.material;
      if (!m) continue;
      m.dashSize = dash;
      m.gapSize = length * 2;
      m.opacity = a * r.fade;
    }
    if (track.current) track.current.material.opacity = 0.16 * r.fade;
  });

  if (!points) return null;
  return (
    <group ref={group} visible={false}>
      {/* Dims the sticker's own shape (black, with the sticker's alpha) */}
      <mesh position-z={0.03} renderOrder={20}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={dim} map={texture} color="#0a0a0a" transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <Line ref={track as never} points={points} color={LIME} lineWidth={1.2} transparent opacity={0} depthTest={false} renderOrder={21} toneMapped={false} />
      <Line ref={glow as never} points={points} color={LIME} lineWidth={9} dashed dashSize={0} gapSize={length * 2} transparent opacity={0} depthTest={false} renderOrder={22} toneMapped={false} />
      <Line ref={core as never} points={points} color={LIME} lineWidth={2.6} dashed dashSize={0} gapSize={length * 2} transparent opacity={0} depthTest={false} renderOrder={23} toneMapped={false} />
    </group>
  );
}
