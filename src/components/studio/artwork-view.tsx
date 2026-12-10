"use client";

import * as React from "react";
import { useEditor } from "@/lib/editor-store";
import { drawSticker } from "@/lib/sticker-art";
import { drawStamp } from "@/lib/stamp-recipe";
import { loadImage } from "@/lib/finish-textures";
import { outlinePath } from "@/lib/die-cut";

/** Flat artwork with the die-cut line drawn as a dashed path. */
export function ArtworkView() {
  const { borderMm, smoothing, finish, artSrc, stampStyle } = useEditor();
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let cancelled = false;
    const draw = async () => {
      const art = await loadImage(artSrc);
      if (cancelled) return;
      if (finish === "stamp") drawStamp(c, { art, style: stampStyle, scale: 2 });
      else {
        const layout = drawSticker(c, { borderMm, scale: 2, art, smoothing });
        if (layout.cut) {
          // dashed cut line, like a print proof
          const ctx = c.getContext("2d")!;
          ctx.save();
          ctx.setTransform(layout.scale, 0, 0, layout.scale, layout.pad * layout.scale, layout.pad * layout.scale);
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#ff3b6b";
          ctx.stroke(outlinePath(layout.cut));
          ctx.restore();
        }
      }
    };
    draw();
    return () => {
      cancelled = true;
    };
  }, [borderMm, smoothing, finish, artSrc, stampStyle]);
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <canvas
        ref={ref}
        className="max-h-full max-w-full object-contain"
        role="img"
        aria-label="Flat sticker artwork with its die-cut outline"
      />
    </div>
  );
}
