"use client";

import dynamic from "next/dynamic";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEditor } from "@/lib/editor-store";
import { FINISH_LABEL, OBJECT_META } from "@/components/editor/editor-meta";
import { ArtworkView } from "./artwork-view";
import { Dock } from "./dock";
import { FloatingWindow } from "./floating-window";
import { Toolbar } from "./toolbar";

const StickerScene = dynamic(() => import("@/components/three/sticker-scene"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-footnote text-subtle">Loading 3D…</div>
  ),
});

export function Studio() {
  const { step, finish, borderMm, object } = useEditor();
  const caption =
    step === "bomb"
      ? `${OBJECT_META[object].label} · drag to spin`
      : `${FINISH_LABEL[finish]} · ${borderMm} mm border · move to tilt`;

  return (
    <TooltipProvider>
      <div className="dot-grid relative h-dvh overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgb(255_255_255/0.05),transparent_60%)]" />
        <Toolbar />
        <main className="absolute inset-0 flex flex-col gap-3 px-3 pt-[68px] pb-[132px] lg:flex-row lg:gap-5 lg:px-5 lg:pt-[84px] lg:pb-[148px]">
          <FloatingWindow title="Artwork" className="hidden lg:flex lg:w-[38%]">
            <div className="canvas-grid absolute inset-0" />
            <ArtworkView />
          </FloatingWindow>
          <FloatingWindow
            title="Preview"
            className="flex-1"
            actions={<span className="hidden rounded-full bg-white/[0.07] px-2 py-0.5 text-caption text-muted sm:inline">{caption}</span>}
          >
            <StickerScene />
          </FloatingWindow>
        </main>
        <Dock />
      </div>
    </TooltipProvider>
  );
}
