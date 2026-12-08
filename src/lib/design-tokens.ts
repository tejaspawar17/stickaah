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
  | "radius-xl";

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
  { id: "glass-blur", label: "Blur", group: "Glass", min: 0, max: 60, step: 1, unit: "px", value: 24 },
  { id: "glass-tint", label: "Tint", group: "Glass", min: 0.2, max: 1, step: 0.01, unit: "", value: 0.62 },
  { id: "glass-border", label: "Edge line", group: "Glass", min: 0, max: 0.3, step: 0.01, unit: "", value: 0.09 },
  { id: "glass-highlight", label: "Top highlight", group: "Glass", min: 0, max: 0.3, step: 0.01, unit: "", value: 0.06 },
  { id: "shadow-strength", label: "Shadow", group: "Glass", min: 0, max: 2, step: 0.05, unit: "", value: 1 },
  { id: "radius-sm", label: "Small radius", group: "Shape", min: 0, max: 16, step: 1, unit: "px", value: 8 },
  { id: "radius-md", label: "Medium radius", group: "Shape", min: 0, max: 24, step: 1, unit: "px", value: 12 },
  { id: "radius-lg", label: "Large radius", group: "Shape", min: 0, max: 36, step: 1, unit: "px", value: 20 },
  { id: "radius-xl", label: "XL radius", group: "Shape", min: 0, max: 48, step: 1, unit: "px", value: 28 },
];

export type SpringName = "snappy" | "smooth" | "bouncy";
export type SpringValues = { stiffness: number; damping: number; mass: number };

export const SPRING_DEFAULTS: Record<SpringName, SpringValues> = {
  snappy: { stiffness: 520, damping: 38, mass: 1 },
  smooth: { stiffness: 240, damping: 30, mass: 1 },
  bouncy: { stiffness: 420, damping: 15, mass: 1 },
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
  setKnob: (id: KnobId, value: number) => void;
  setSpring: (name: SpringName, patch: Partial<SpringValues>) => void;
  reset: () => void;
};

export const useDesignTokens = create<TokenState>()(
  persist(
    (set) => ({
      knobs: knobDefaults,
      springs: SPRING_DEFAULTS,
      setKnob: (id, value) => set((s) => ({ knobs: { ...s.knobs, [id]: value } })),
      setSpring: (name, patch) =>
        set((s) => ({ springs: { ...s.springs, [name]: { ...s.springs[name], ...patch } } })),
      reset: () => set({ knobs: knobDefaults, springs: SPRING_DEFAULTS }),
    }),
    { name: "stickaah-design-tokens", version: 1 },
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
export function exportTokens(state: Pick<TokenState, "knobs" | "springs">) {
  const lines = KNOBS.map((k) => `--${k.id}: ${knobCss(k.id, state.knobs[k.id])};`);
  const springs = (Object.keys(state.springs) as SpringName[]).map(
    (n) => `${n}: stiffness ${state.springs[n].stiffness}, damping ${state.springs[n].damping}`,
  );
  return ["Stickaah tokens", ...lines, "", "Springs", ...springs].join("\n");
}
