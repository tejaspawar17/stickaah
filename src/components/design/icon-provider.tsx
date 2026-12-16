"use client";

import { IconContext } from "@phosphor-icons/react";

/** Phosphor Light everywhere: thin 1px-feeling strokes, like Endless Tools' icons. */
export function IconProvider({ children }: { children: React.ReactNode }) {
  return <IconContext.Provider value={{ weight: "light" }}>{children}</IconContext.Provider>;
}
