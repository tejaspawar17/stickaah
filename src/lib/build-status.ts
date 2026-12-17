/**
 * One "building" state for every finish, read by the loader: the lime cut
 * line on the 3D sticker, the caption and the ring on the finish tile.
 * The newest build always wins, so picking another finish mid-build just
 * takes over.
 */
import * as React from "react";
import { create } from "zustand";
import type { Finish } from "./editor-store";

type BuildState = {
  /** Id of the newest build; older builds can't change anything. */
  id: number;
  finish: Finish | null;
  active: boolean;
  started: number;
  ended: number;
  /** Real progress 0-1 from the stitch maker; null = estimate from time. */
  progress: number | null;
  /** True for builds known to be long (a fresh Embroidery or Knit stitch build). */
  long: boolean;
};

export const useBuild = create<BuildState>(() => ({ id: 0, finish: null, active: false, started: 0, ended: 0, progress: null, long: false }));

/** Waits shorter than this show nothing (no flicker for quick changes). */
export const SHOW_AFTER_MS = 400;
/** Short builds only get the light loader (tile ring + caption) until this. */
export const FULL_AFTER_MS = 2000;

export function beginBuild(finish: Finish) {
  const id = useBuild.getState().id + 1;
  useBuild.setState({ id, finish, active: true, started: performance.now(), progress: null, long: false });
  return id;
}

export function markLong(id: number) {
  if (useBuild.getState().id === id) useBuild.setState({ long: true, progress: 0 });
}

export function reportProgress(id: number, progress: number) {
  if (useBuild.getState().id === id) useBuild.setState({ progress });
}

export function endBuild(id: number) {
  const s = useBuild.getState();
  if (s.id === id && s.active) useBuild.setState({ active: false, ended: performance.now(), progress: 1 });
}

/** Progress shown to people: the real value, or a guess that eases toward 90%. */
export function shownProgress(s: BuildState, now = performance.now()) {
  if (!s.active) return 1;
  if (s.progress !== null) return s.progress;
  return 0.9 * (1 - Math.exp(-(now - s.started) / 1500));
}

/** "none" | "light" | "full", re-checked as time passes. */
export function loaderLevel(s: BuildState, now = performance.now()): "none" | "light" | "full" {
  if (!s.active) return "none";
  const t = now - s.started;
  if (t < SHOW_AFTER_MS) return "none";
  return s.long || t >= FULL_AFTER_MS ? "full" : "light";
}

/** Loader level and progress for React UI, ticking while a build runs. */
export function useLoader() {
  const s = useBuild();
  const [now, setNow] = React.useState(0);
  React.useEffect(() => {
    if (!s.active) return;
    let raf = 0;
    const tick = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.active, s.id]);
  const t = s.active ? Math.max(now, s.started) : now;
  return { level: loaderLevel(s, t), progress: shownProgress(s, t), finish: s.finish, active: s.active };
}

export const BUILD_VERB: Partial<Record<Finish, string>> = {
  fabric: "Stitching embroidery",
  knit: "Knitting",
  paper: "Laying paper",
  comic: "Printing comic",
  stamp: "Inking stamp",
};
export const buildVerb = (f: Finish | null) => (f && BUILD_VERB[f]) ?? "Cutting sticker";
