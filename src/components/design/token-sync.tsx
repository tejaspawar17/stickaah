"use client";

import * as React from "react";
import { KNOBS, knobCss, useDesignTokens } from "@/lib/design-tokens";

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
  return null;
}
