"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FINISHES, useEditor } from "@/lib/editor-store";
import { useSpring } from "@/lib/design-tokens";
import { FINISH_LABEL, OBJECT_META } from "@/components/editor/editor-meta";
import { ArtworkView } from "./artwork-view";
import { DropZone, useArtPicker } from "./add-art";
import { FinishStrip } from "./finish-strip";
import { FloatingWindow } from "./floating-window";
import { TopBar } from "./top-bar";

const StickerScene = dynamic(() => import("@/components/three/sticker-scene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-footnote text-subtle">Loading 3D…</div>,
});

/** Keyboard: 1–9 finishes, ←/→ step through them, O toggles the object view, A the artwork, U adds art, S saves. */
function useShortcuts(openPicker: () => void, openSave: () => void) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest("input, textarea, [role=slider], [role=dialog], [role=menu]")) return;
      const s = useEditor.getState();
      const i = FINISHES.indexOf(s.finish);
      if (/^[1-9]$/.test(e.key)) s.setFinish(FINISHES[Number(e.key) - 1]);
      else if (e.key === "ArrowRight" && !t.closest("[role=radiogroup]")) s.setFinish(FINISHES[(i + 1) % FINISHES.length]);
      else if (e.key === "ArrowLeft" && !t.closest("[role=radiogroup]")) s.setFinish(FINISHES[(i - 1 + FINISHES.length) % FINISHES.length]);
      else if (e.key === "o") s.setView(s.view === "object" ? "sticker" : "object");
      else if (e.key === "a") s.toggleArtwork();
      else if (e.key === "u") openPicker();
      else if (e.key === "s") openSave();
      else if (e.key === "c") document.querySelector<HTMLElement>('[data-shortcut="c"]')?.click();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPicker, openSave]);
}

function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  const smooth = useSpring("smooth");
  React.useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, 3200);
    return () => clearTimeout(id);
  }, [message, onDone]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={smooth}
            className="glass rounded-[var(--radius-md)] px-4 py-2.5 text-footnote"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Studio() {
  const { view, finish, borderMm, object, showArtwork, artName, artSrc, resetArt } = useEditor();
  const [toast, setToast] = React.useState<string | null>(null);
  const clearToast = React.useCallback(() => setToast(null), []);
  const [saveOpen, setSaveOpen] = React.useState(false);
  const picker = useArtPicker(setToast);
  const openSave = React.useCallback(() => setSaveOpen(true), []);
  useShortcuts(picker.open, openSave);
  const smooth = useSpring("smooth");

  const caption =
    view === "object"
      ? `${OBJECT_META[object].label} · drag to spin`
      : `${FINISH_LABEL[finish]} · ${borderMm} mm border · move to tilt`;

  return (
    <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <div className="dot-grid relative h-dvh overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgb(255_255_255/0.06),transparent_60%)]" />
        {picker.input}

        {/* The sticker is the screen */}
        <main className="absolute inset-0 pt-[112px] pb-[84px] md:pt-[76px] lg:pt-[88px] lg:pb-[96px]">
          <h1 className="sr-only">Stickaah sticker editor</h1>
          <motion.div
            key={view}
            className="h-full"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={smooth}
          >
            <StickerScene />
          </motion.div>
        </main>

        {/* Caption and the current art */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[76px] z-10 flex flex-col items-center gap-1 lg:bottom-[92px]">
          <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-caption text-muted backdrop-blur">{caption}</span>
          {artSrc.startsWith("blob:") && (
            <button type="button" onClick={resetArt} className="pointer-events-auto text-caption text-subtle underline-offset-2 hover:text-foreground hover:underline">
              {artName} · back to the sample
            </button>
          )}
        </div>

        {/* Optional flat artwork for desktop power users */}
        <AnimatePresence>
          {showArtwork && (
            <motion.div
              key="artwork"
              initial={{ opacity: 0, x: -24, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -24, scale: 0.97 }}
              transition={smooth}
              className="absolute top-[88px] bottom-[96px] left-5 z-10 hidden w-[min(380px,30vw)] lg:flex"
            >
              <FloatingWindow title="Flat artwork" className="w-full">
                <div className="canvas-grid absolute inset-0" />
                <ArtworkView />
              </FloatingWindow>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          className="pointer-events-none absolute inset-x-0 top-0 z-20"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...smooth, delay: 0.05 }}
        >
          <TopBar onAddArt={picker.open} saveOpen={saveOpen} setSaveOpen={setSaveOpen} />
        </motion.div>
        <motion.div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...smooth, delay: 0.15 }}
        >
          <FinishStrip />
        </motion.div>
        <DropZone onError={setToast} />
        <Toast message={toast} onDone={clearToast} />
      </div>
    </TooltipProvider>
    </MotionConfig>
  );
}
