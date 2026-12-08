"use client";

import * as React from "react";
import { KNOBS, TYPE_PAIRS, knobCss, useDesignTokens } from "@/lib/design-tokens";

/** Writes tweaked knob values onto <html>, so every screen picks them up. */
export function TokenSync() {
  const knobs = useDesignTokens((s) => s.knobs);
  React.useEffect(() => {
    const root = document.documentElement;
    for (const k of KNOBS) {
      if (knobs[k.id] === k.value) root.style.removeProperty(`--${k.id}`);
      else root.style.setProperty(`--${k.id}`, knobCss(k.id, knobs[k.id]));
    }
  }, [knobs]);

  const typePair = useDesignTokens((s) => s.typePair);
  React.useEffect(() => {
    const root = document.documentElement;
    const pair = TYPE_PAIRS.find((p) => p.id === typePair) ?? TYPE_PAIRS[0];
    if (pair.id === TYPE_PAIRS[0].id) {
      for (const v of ["--font-ui", "--display-font", "--display-weight", "--display-tracking"]) root.style.removeProperty(v);
      root.style.removeProperty("--font-display");
      return;
    }
    root.style.setProperty("--font-ui", `var(${pair.ui})`);
    root.style.setProperty("--font-display", `var(${pair.display})`);
    root.style.setProperty("--display-weight", String(pair.weight));
    root.style.setProperty("--display-tracking", pair.tracking);
  }, [typePair]);
  return null;
}
