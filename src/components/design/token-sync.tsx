"use client";

import * as React from "react";
import { DISPLAY_FONTS, KNOBS, UI_FONTS, knobCss, useDesignTokens } from "@/lib/design-tokens";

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

  const displayFont = useDesignTokens((s) => s.displayFont);
  const uiFont = useDesignTokens((s) => s.uiFont);
  const headingWeight = useDesignTokens((s) => s.headingWeight);
  React.useEffect(() => {
    const root = document.documentElement;
    const d = DISPLAY_FONTS.find((f) => f.id === displayFont) ?? DISPLAY_FONTS[0];
    const u = UI_FONTS.find((f) => f.id === uiFont) ?? UI_FONTS[0];
    if (d.id === DISPLAY_FONTS[0].id) {
      for (const v of ["--font-display", "--display-weight", "--display-tracking"]) root.style.removeProperty(v);
    } else {
      root.style.setProperty("--font-display", `var(${d.cssVar})`);
      root.style.setProperty("--display-weight", String(d.weight));
      root.style.setProperty("--display-tracking", d.tracking);
    }
    if (headingWeight != null) root.style.setProperty("--display-weight", String(headingWeight));
    if (u.id === UI_FONTS[0].id) root.style.removeProperty("--font-ui");
    else root.style.setProperty("--font-ui", `var(${u.cssVar})`);
  }, [displayFont, uiFont, headingWeight]);
  return null;
}
