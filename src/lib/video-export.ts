import { create } from "zustand";

/**
 * Video export: the live 3D view, recorded frame by frame in the browser
 * (WebCodecs + Mediabunny, no server) into an MP4 that loops cleanly.
 * The 3D canvas registers the recorder here; the Export window calls it.
 */

export const VIDEO_SIZES = {
  square: { label: "Square", sub: "1080 × 1080, feed", w: 1080, h: 1080 },
  story: { label: "Story", sub: "1080 × 1920, reels", w: 1080, h: 1920 },
  wide: { label: "Wide", sub: "1920 × 1080", w: 1920, h: 1080 },
} as const;
export type VideoSize = keyof typeof VIDEO_SIZES;

export const VIDEO_FPS = 30;
/** Single sticker: one slow rock, so the light slides across the finish. */
export const TILT_LOOP_SECONDS = 4;
/**
 * Object view: Tejas's Blender rotation file (Step-up-cone-rotation.blend):
 * 360° over frames 1–60 at 24 fps with an eased start and stop. Two turns,
 * so the clip is long enough for an Instagram reel (3 s minimum).
 */
export const SPIN_SECONDS = 60 / 24 + 1 / 24;
export const SPIN_TURNS = 2;

/**
 * While a video records, the scene follows this script instead of the
 * pointer or the live clock. `phase` runs 0..1 over the clip.
 */
export const videoMotion = { active: false, phase: 0 };

/** Blender's auto-clamped ease for one turn (0..1 → 0..1). */
export const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** Tilt for the sticker loop at a phase, radians. Loops cleanly at 0 and 1. */
export function tiltAt(phase: number) {
  const a = phase * Math.PI * 2;
  return { x: -0.16 * Math.cos(a) + 0.04, y: 0.42 * Math.sin(a) };
}

type Recorder = (size: VideoSize, onProgress: (p: number) => void) => Promise<Blob>;

type VideoState = {
  record: Recorder | null;
  register: (fn: Recorder | null) => void;
  /** 0..1 while recording, otherwise null; the stage shows a cover meanwhile */
  progress: number | null;
  setProgress: (p: number | null) => void;
};

export const useVideo = create<VideoState>((set) => ({
  record: null,
  register: (record) => set({ record }),
  progress: null,
  setProgress: (progress) => set({ progress }),
}));
