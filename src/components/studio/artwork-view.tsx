"use client";

import * as React from "react";
import { useEditor } from "@/lib/editor-store";
import { SAMPLE_ART_SRC, drawSticker } from "@/lib/sticker-art";
import { loadImage } from "@/lib/finish-textures";

/** Flat artwork with the die-cut line drawn as a dashed path. */
export function ArtworkView() {
  const { borderMm, finish } = useEditor();
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let cancelled = false;
    const draw = async () => {
      const art = await loadImage(SAMPLE_ART_SRC);
      if (!cancelled) drawSticker(c, { borderMm, stamp: finish === "stamp", scale: 2, art });
    };
    draw();
    return () => {
      cancelled = true;
    };
  }, [borderMm, finish]);
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <canvas
        ref={ref}
        className="max-h-full max-w-full object-contain drop-shadow-[0_0_0.5px_rgba(255,255,255,0.9)] [filter:drop-shadow(0_0_1px_#d4ff3a)_drop-shadow(0_12px_24px_rgb(0_0_0/0.6))]"
        role="img"
        aria-label="Flat sticker artwork with its die-cut outline"
      />
    </div>
  );
}
