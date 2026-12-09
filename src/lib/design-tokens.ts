import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Tweakable design tokens.
 * CSS knobs map one-to-one onto custom properties in globals.css.
 * Springs feed Motion. Defaults here must match globals.css.
 */
export type KnobId =
  | "glass-blur"
  | "glass-tint"
  | "glass-border"
  | "glass-highlight"
  | "shadow-strength"
  | "radius-sm"
  | "radius-md"
  | "radius-lg"
  | "radius-xl"
  | "corner-smoothing";

export type Knob = {
  id: KnobId;
  label: string;
  group: "Glass" | "Shape";
  min: number;
  max: number;
  step: number;
  unit: "px" | "";
  value: number;
};

export const KNOBS: Knob[] = [
  { id: "glass-blur", label: "Blur", group: "Glass", min: 0, max: 60, step: 1, unit: "px", value: 34 },
  { id: "glass-tint", label: "Tint", group: "Glass", min: 0.2, max: 1, step: 0.01, unit: "", value: 0.79 },
  { id: "glass-border", label: "Edge line", group: "Glass", min: 0, max: 0.3, step: 0.01, unit: "", value: 0.09 },
  { id: "glass-highlight", label: "Top highlight", group: "Glass", min: 0, max: 0.3, step: 0.01, unit: "", value: 0.06 },
  { id: "shadow-strength", label: "Shadow", group: "Glass", min: 0, max: 2, step: 0.05, unit: "", value: 0.95 },
  { id: "radius-sm", label: "Small radius", group: "Shape", min: 0, max: 16, step: 1, unit: "px", value: 8 },
  { id: "radius-md", label: "Medium radius", group: "Shape", min: 0, max: 24, step: 1, unit: "px", value: 12 },
  { id: "radius-lg", label: "Large radius", group: "Shape", min: 0, max: 36, step: 1, unit: "px", value: 16 },
  { id: "radius-xl", label: "XL radius", group: "Shape", min: 0, max: 48, step: 1, unit: "px", value: 20 },
  { id: "corner-smoothing", label: "Corner smoothing (1 = round, 2 = squircle)", group: "Shape", min: 1, max: 2, step: 0.05, unit: "", value: 1.5 },
];

export type DisplayFont = {
  id: string;
  name: string;
  note: string;
  cssVar: string;
  weight: number;
  tracking: string;
};
export type UiFont = { id: string; name: string; note: string; cssVar: string };

/** Headings and the logo. Any of these can go with any interface font. */
export const DISPLAY_FONTS: DisplayFont[] = [
  { id: "bricolage", name: "Bricolage Grotesque", note: "Chosen (8 Dec). Friendly grotesk, set light", cssVar: "--font-bricolage", weight: 500, tracking: "-0.025em" },
  { id: "geist", name: "Geist", note: "Clean, Vercel-like", cssVar: "--font-geist-sans", weight: 600, tracking: "-0.025em" },
  { id: "inter", name: "Inter", note: "What Endless Tools uses. Quiet and precise", cssVar: "--font-inter", weight: 600, tracking: "-0.03em" },
  { id: "instrument-serif", name: "Instrument Serif", note: "Editorial serif, very current", cssVar: "--font-instrument-serif", weight: 400, tracking: "-0.01em" },
  { id: "fraunces", name: "Fraunces", note: "Soft, warm, a bit retro", cssVar: "--font-fraunces", weight: 600, tracking: "-0.02em" },
  { id: "dm-serif", name: "DM Serif Display", note: "High-contrast classic", cssVar: "--font-dm-serif", weight: 400, tracking: "-0.01em" },
  { id: "gloock", name: "Gloock", note: "Heavy, fashion-magazine serif", cssVar: "--font-gloock", weight: 400, tracking: "-0.01em" },
  { id: "young-serif", name: "Young Serif", note: "Friendly old-style serif", cssVar: "--font-young-serif", weight: 400, tracking: "-0.01em" },
  { id: "unbounded", name: "Unbounded", note: "Wide and bubbly, sticker-like", cssVar: "--font-unbounded", weight: 700, tracking: "-0.03em" },
  { id: "syne", name: "Syne", note: "Arty, stretched, gallery feel", cssVar: "--font-syne", weight: 800, tracking: "-0.02em" },
  { id: "space-grotesk", name: "Space Grotesk", note: "Quirky tech grotesk", cssVar: "--font-space-grotesk", weight: 700, tracking: "-0.03em" },
  { id: "archivo-black", name: "Archivo Black", note: "Poster-bold, punchy", cssVar: "--font-archivo-black", weight: 400, tracking: "-0.02em" },
  { id: "bagel", name: "Bagel Fat One", note: "Puffy, sticker-shop fun", cssVar: "--font-bagel", weight: 400, tracking: "0em" },
  { id: "climate", name: "Climate Crisis", note: "Melting display, very loud", cssVar: "--font-climate", weight: 400, tracking: "-0.02em" },
  { id: "big-shoulders", name: "Big Shoulders", note: "Tall, condensed, street signage", cssVar: "--font-big-shoulders", weight: 800, tracking: "0em" },
  { id: "familjen", name: "Familjen Grotesk", note: "Swiss with a twist", cssVar: "--font-familjen", weight: 700, tracking: "-0.02em" },
];

/** Everything else: buttons, labels, body text. */
export const UI_FONTS: UiFont[] = [
  { id: "inter", name: "Inter", note: "Chosen (8 Dec). What Endless Tools uses", cssVar: "--font-inter" },
  { id: "geist-sans", name: "Geist", note: "Clean, Vercel-like", cssVar: "--font-geist-sans" },
  { id: "inter-tight", name: "Inter Tight", note: "Neutral, compact, the safe pro choice", cssVar: "--font-inter-tight" },
  { id: "dm-sans", name: "DM Sans", note: "Soft geometric", cssVar: "--font-dm-sans" },
  { id: "manrope", name: "Manrope", note: "Rounded, modern", cssVar: "--font-manrope" },
  { id: "jakarta", name: "Plus Jakarta Sans", note: "Friendly, startup-y", cssVar: "--font-jakarta" },
  { id: "figtree", name: "Figtree", note: "Warm and very readable", cssVar: "--font-figtree" },
  { id: "onest", name: "Onest", note: "Crisp, slightly technical", cssVar: "--font-onest" },
  { id: "space-grotesk", name: "Space Grotesk", note: "Quirky, matches a techy display", cssVar: "--font-space-grotesk" },
];

export type SpringName = "snappy" | "smooth" | "bouncy";
export type SpringValues = { stiffness: number; damping: number; mass: number };

export const SPRING_DEFAULTS: Record<SpringName, SpringValues> = {
  // Softer and close to critically damped: they settle without wobble
  snappy: { stiffness: 380, damping: 36, mass: 1 },
  smooth: { stiffness: 170, damping: 26, mass: 1 },
  bouncy: { stiffness: 260, damping: 19, mass: 1 },
};

export const SPRING_USE: Record<SpringName, string> = {
  snappy: "Presses, toggles, tab pill, tooltips",
  smooth: "Windows, sheets, panels changing",
  bouncy: "Sticker drops, selections, peel-off",
};

const knobDefaults = Object.fromEntries(KNOBS.map((k) => [k.id, k.value])) as Record<KnobId, number>;

type TokenState = {
  knobs: Record<KnobId, number>;
  springs: Record<SpringName, SpringValues>;
  displayFont: string;
  uiFont: string;
  /** Heading weight override. null = the font's own default. */
  headingWeight: number | null;
  setHeadingWeight: (w: number | null) => void;
  setDisplayFont: (id: string) => void;
  setUiFont: (id: string) => void;
  setKnob: (id: KnobId, value: number) => void;
  setSpring: (name: SpringName, patch: Partial<SpringValues>) => void;
  reset: () => void;
};

export const useDesignTokens = create<TokenState>()(
  persist(
    (set) => ({
      knobs: knobDefaults,
      springs: SPRING_DEFAULTS,
      displayFont: DISPLAY_FONTS[0].id,
      uiFont: UI_FONTS[0].id,
      setDisplayFont: (displayFont) => set({ displayFont }),
      setUiFont: (uiFont) => set({ uiFont }),
      headingWeight: null,
      setHeadingWeight: (headingWeight) => set({ headingWeight }),
      setKnob: (id, value) => set((s) => ({ knobs: { ...s.knobs, [id]: value } })),
      setSpring: (name, patch) =>
        set((s) => ({ springs: { ...s.springs, [name]: { ...s.springs[name], ...patch } } })),
      reset: () => set({ knobs: knobDefaults, springs: SPRING_DEFAULTS, displayFont: DISPLAY_FONTS[0].id, uiFont: UI_FONTS[0].id, headingWeight: null }),
    }),
    { name: "stickaah-design-tokens", version: 6, migrate: (old) => ({ ...(old as object), knobs: knobDefaults, springs: SPRING_DEFAULTS, displayFont: DISPLAY_FONTS[0].id, uiFont: UI_FONTS[0].id, headingWeight: null }) as TokenState },
  ),
);

/** Motion transition for a named spring preset, live from the tweak panel. */
export function useSpring(name: SpringName) {
  const s = useDesignTokens((st) => st.springs[name]);
  return { type: "spring" as const, ...s };
}

export function knobCss(id: KnobId, value: number) {
  const knob = KNOBS.find((k) => k.id === id)!;
  return `${value}${knob.unit}`;
}

/** The current values as text, ready to paste back to Claude. */
export function exportTokens(state: Pick<TokenState, "knobs" | "springs" | "displayFont" | "uiFont" | "headingWeight">) {
  const d = DISPLAY_FONTS.find((f) => f.id === state.displayFont) ?? DISPLAY_FONTS[0];
  const u = UI_FONTS.find((f) => f.id === state.uiFont) ?? UI_FONTS[0];
  const lines = KNOBS.map((k) => `--${k.id}: ${knobCss(k.id, state.knobs[k.id])};`);
  const springs = (Object.keys(state.springs) as SpringName[]).map(
    (n) => `${n}: stiffness ${state.springs[n].stiffness}, damping ${state.springs[n].damping}`,
  );
  return ["Stickaah tokens", `Display font: ${d.name}`, `Interface font: ${u.name}`, `Heading weight: ${state.headingWeight ?? d.weight}`, ...lines, "", "Springs", ...springs].join("\n");
}
