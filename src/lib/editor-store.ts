import { create } from "zustand";

export const STEPS = ["upload", "cut", "finish", "bomb", "export"] as const;
export type Step = (typeof STEPS)[number];

export const FINISHES = [
  "glossy",
  "matte",
  "holo",
  "glitter",
  "chrome",
  "paper",
  "crumpled",
  "stamp",
  "fabric",
] as const;
export type Finish = (typeof FINISHES)[number];

export const OBJECTS = ["soda-can", "lemon", "traffic-cone", "floppy-disk"] as const;
export type BombObject = (typeof OBJECTS)[number];

type EditorState = {
  step: Step;
  finish: Finish;
  borderMm: number;
  smoothing: number;
  object: BombObject;
  setStep: (step: Step) => void;
  setFinish: (finish: Finish) => void;
  setBorderMm: (mm: number) => void;
  setSmoothing: (value: number) => void;
  setObject: (object: BombObject) => void;
};

export const useEditor = create<EditorState>((set) => ({
  step: "upload",
  finish: "holo",
  borderMm: 6,
  smoothing: 60,
  object: "soda-can",
  setStep: (step) => set({ step }),
  setFinish: (finish) => set({ finish }),
  setBorderMm: (borderMm) => set({ borderMm }),
  setSmoothing: (smoothing) => set({ smoothing }),
  setObject: (object) => set({ object }),
}));
