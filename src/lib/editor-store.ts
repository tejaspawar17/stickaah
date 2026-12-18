import { create } from "zustand";
import { SAMPLE_ART_SRC } from "@/lib/sticker-art";
import type { StampStyle } from "@/lib/stamp-recipe";
import type { GlossyFilm } from "@/lib/glossy-film";
import type { HoloFilm, HoloWhite } from "@/lib/holo-print";
import type { CutOptions, CutShape } from "@/lib/sticker-art";
import { useShallow } from "zustand/react/shallow";

/**
 * Editor state for the three-moment flow:
 * 1. add art (a sample is loaded so there is always a sticker on screen)
 * 2. pick a finish (the main playground)
 * 3. save or share
 * Cut settings and the object view are secondary, one tap away.
 */
/** Every finish the renderer knows. Matte, chrome and glitter are parked for now. */
export const ALL_FINISHES = [
  "glossy", "holo", "crumpled", "paper", "stamp", "fabric", "stitch",
  "foil", "flock", "perforated", "comic", "foam", "satin", "fleece", "mesh", "knit",
  "matte", "chrome", "glitter",
] as const;
export type Finish = (typeof ALL_FINISHES)[number];

/**
 * The finishes shown in the app, in picker groups (Tejas, 10 Dec: the 7 core
 * finishes plus 8 materials; Comic print replaced Perforated in the picker the same day). Number keys 1–9 pick the first nine; the arrow
 * keys step through all of them. Tejas, 14 Dec: Foil, Foam, Flock, Stitches, Satin,
 * Fleece and Mesh removed from the picker (their code is kept).
 */
export const FINISH_GROUPS: { label: string; finishes: Finish[] }[] = [
  { label: "Vinyl & foil", finishes: ["glossy", "holo", "crumpled"] },
  { label: "Paper", finishes: ["paper", "stamp", "comic"] },
  { label: "Fabric", finishes: ["fabric", "knit"] },
];
export const FINISHES: Finish[] = FINISH_GROUPS.flatMap((g) => g.finishes);

/** Sticker-bomb models: Tejas's Blender "Step-up" scenes, exported to public/models (scripts/blender). */
export const OBJECTS = ["cone", "lime", "drain-cleaner", "stone", "barrier", "jerrycan"] as const;
export type BombObject = (typeof OBJECTS)[number];

export type View = "sticker" | "object";

/** Knit: stitches across the sticker for a Stitch size value (small = many). */
export const knitAcross = (size: number) => Math.round(80 - size * 0.5);

/**
 * Cut defaults. Size is the finished sticker's longest side. A 3 mm border on
 * a 7.5 cm sticker looks the same as the old 6 mm "unsized" border did
 * (Tejas, 18 Dec: real size added, so the border is now real millimetres).
 */
export const DEFAULTS = { finish: "glossy" as Finish, borderMm: 3, smoothing: 60, sizeMm: 75, cutShape: "contour" as CutShape };
/** Size presets in the Cut window, in mm */
export const SIZE_PRESETS = [50, 75, 100] as const;
export const SIZE_RANGE = { min: 30, max: 300 };

type EditorState = {
  view: View;
  finish: Finish;
  borderMm: number;
  smoothing: number;
  /** finished sticker's longest side, mm */
  sizeMm: number;
  cutShape: CutShape;
  setSizeMm: (mm: number) => void;
  setCutShape: (shape: CutShape) => void;
  object: BombObject;
  artSrc: string;
  artName: string;
  showArtwork: boolean;
  stampStyle: StampStyle;
  glossyFilm: GlossyFilm;
  holoFilm: HoloFilm;
  holoWhite: HoloWhite;
  /** Inflate: the sticker becomes a sewn cushion. Two plain sliders, 0..100. */
  inflate: boolean;
  puffiness: number;
  seamWrinkles: number;
  /** Knit stitch size, 0 (small) .. 100 (large) */
  knitSize: number;
  /** Object view: how many stickers (4..12) and how mixed their sizes are (0..100) */
  stickerCount: number;
  /** Sticker bomb: the sticker being edited (by id), the layout's seed, and "add one" requests */
  bombSelected: number | null;
  setBombSelected: (id: number | null) => void;
  bombSeed: number;
  shuffleBomb: () => void;
  bombAddTick: number;
  addBombSticker: () => void;
  stickerSizeMix: number;
  setStickerCount: (v: number) => void;
  setStickerSizeMix: (v: number) => void;
  setKnitSize: (v: number) => void;
  setInflate: (on: boolean) => void;
  setPuffiness: (v: number) => void;
  setSeamWrinkles: (v: number) => void;
  setGlossyFilm: (film: GlossyFilm) => void;
  setHoloFilm: (film: HoloFilm) => void;
  setHoloWhite: (white: HoloWhite) => void;
  setStampStyle: (style: StampStyle) => void;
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
  sizeMm: DEFAULTS.sizeMm,
  cutShape: DEFAULTS.cutShape,
  setSizeMm: (sizeMm) => set({ sizeMm: Math.min(SIZE_RANGE.max, Math.max(SIZE_RANGE.min, Math.round(sizeMm))) }),
  setCutShape: (cutShape) => set({ cutShape }),
  object: "cone",
  artSrc: SAMPLE_ART_SRC,
  artName: "Sample: duck",
  showArtwork: false,
  stampStyle: "engraved",
  glossyFilm: "smooth",
  holoFilm: "rainbow",
  holoWhite: "border",
  inflate: false,
  puffiness: 60,
  seamWrinkles: 40,
  knitSize: 40,
  stickerCount: 7,
  bombSelected: null,
  setBombSelected: (bombSelected) => set({ bombSelected }),
  bombSeed: 7,
  shuffleBomb: () => set((st) => ({ bombSeed: (st.bombSeed * 48271 + 11) % 2147483647, bombSelected: null })),
  bombAddTick: 0,
  addBombSticker: () => set((st) => ({ bombAddTick: st.bombAddTick + 1 })),
  stickerSizeMix: 50,
  setStickerCount: (stickerCount) => set({ stickerCount }),
  setStickerSizeMix: (stickerSizeMix) => set({ stickerSizeMix }),
  setKnitSize: (knitSize) => set({ knitSize }),
  setInflate: (inflate) => set({ inflate }),
  setPuffiness: (puffiness) => set({ puffiness }),
  setSeamWrinkles: (seamWrinkles) => set({ seamWrinkles }),
  setGlossyFilm: (glossyFilm) => set({ glossyFilm }),
  setHoloFilm: (holoFilm) => set({ holoFilm }),
  setHoloWhite: (holoWhite) => set({ holoWhite }),
  setStampStyle: (stampStyle) => set({ stampStyle }),
  setView: (view) => set({ view, bombSelected: null }),
  setFinish: (finish) => set({ finish }),
  setBorderMm: (borderMm) => set({ borderMm }),
  setSmoothing: (smoothing) => set({ smoothing }),
  setObject: (object) => set({ object, bombSelected: null }),
  setArt: (artSrc, artName) => {
    const old = get().artSrc;
    if (old.startsWith("blob:")) URL.revokeObjectURL(old);
    set({ artSrc, artName });
  },
  resetArt: () => get().setArt(SAMPLE_ART_SRC, "Sample: duck"),
  resetCut: () => set({ borderMm: DEFAULTS.borderMm, smoothing: DEFAULTS.smoothing, sizeMm: DEFAULTS.sizeMm, cutShape: DEFAULTS.cutShape }),
  toggleArtwork: () => set((s) => ({ showArtwork: !s.showArtwork })),
}));

/** The cut settings as one object, for drawSticker and the exports. */
export const useCut = (): CutOptions =>
  useEditor(useShallow((s) => ({ borderMm: s.borderMm, smoothing: s.smoothing, sizeMm: s.sizeMm, shape: s.cutShape })));

/** A stable text key for caches (embroidery stitches etc.). */
export const cutKey = (c: CutOptions) => `${c.borderMm}|${c.smoothing}|${c.sizeMm}|${c.shape}`;
