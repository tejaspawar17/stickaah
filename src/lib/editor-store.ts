import { create } from "zustand";
import { SAMPLE_ART_SRC } from "@/lib/sticker-art";

/**
 * Editor state for the three-moment flow:
 * 1. add art (a sample is loaded so there is always a sticker on screen)
 * 2. pick a finish (the main playground)
 * 3. save or share
 * Cut settings and the object view are secondary, one tap away.
 */
/** Every finish the renderer knows. Matte, chrome and glitter are parked for now. */
export const ALL_FINISHES = ["glossy", "holo", "crumpled", "paper", "stamp", "fabric", "stitch", "matte", "chrome", "glitter"] as const;
export type Finish = (typeof ALL_FINISHES)[number];

/** The main finishes shown in the app (Tejas, 9 Dec). Keys 1–7 follow this order. */
export const FINISHES: Finish[] = ["glossy", "holo", "crumpled", "paper", "stamp", "fabric", "stitch"];

export const OBJECTS = ["soda-can", "lemon", "traffic-cone", "floppy-disk"] as const;
export type BombObject = (typeof OBJECTS)[number];

export type View = "sticker" | "object";

export const DEFAULTS = { finish: "glossy" as Finish, borderMm: 6, smoothing: 60 };

type EditorState = {
  view: View;
  finish: Finish;
  borderMm: number;
  smoothing: number;
  object: BombObject;
  artSrc: string;
  artName: string;
  showArtwork: boolean;
  setView: (view: View) => void;
  setFinish: (finish: Finish) => void;
  setBorderMm: (mm: number) => void;
  setSmoothing: (value: number) => void;
  setObject: (object: BombObject) => void;
  setArt: (src: string, name: string) => void;
  resetArt: () => void;
  resetCut: () => void;
  toggleArtwork: () => void;
};

export const useEditor = create<EditorState>((set, get) => ({
  view: "sticker",
  finish: DEFAULTS.finish,
  borderMm: DEFAULTS.borderMm,
  smoothing: DEFAULTS.smoothing,
  object: "soda-can",
  artSrc: SAMPLE_ART_SRC,
  artName: "Sample: duck",
  showArtwork: false,
  setView: (view) => set({ view }),
  setFinish: (finish) => set({ finish }),
  setBorderMm: (borderMm) => set({ borderMm }),
  setSmoothing: (smoothing) => set({ smoothing }),
  setObject: (object) => set({ object }),
  setArt: (artSrc, artName) => {
    const old = get().artSrc;
    if (old.startsWith("blob:")) URL.revokeObjectURL(old);
    set({ artSrc, artName });
  },
  resetArt: () => get().setArt(SAMPLE_ART_SRC, "Sample: duck"),
  resetCut: () => set({ borderMm: DEFAULTS.borderMm, smoothing: DEFAULTS.smoothing }),
  toggleArtwork: () => set((s) => ({ showArtwork: !s.showArtwork })),
}));
