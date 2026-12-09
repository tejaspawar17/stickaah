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
import { InspectorPanel, InspectorSheet } from "./inspector";
import { SaveDialog } from "./save-dialog";
import { Dialog } from "@/components/ui/dialog";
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
  const { view, finish, borderMm, object, showArtwork } = useEditor();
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
      <div className="flex h-dvh flex-col overflow-hidden bg-surface-canvas">
        {picker.input}
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={smooth} className="relative z-20 shrink-0">
          <TopBar onSave={openSave} />
        </motion.div>

        <div className="relative flex min-h-0 flex-1">
          {/* Canvas */}
          <div className="dot-grid relative min-w-0 flex-1">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgb(255_255_255/0.05),transparent_60%)]" />
            <main className="absolute inset-0 pb-[188px] lg:pb-10">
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

            <div className="pointer-events-none absolute inset-x-0 bottom-[196px] z-10 flex justify-center lg:bottom-4">
              <span className="rounded-full bg-[var(--gray-90)]/80 px-2.5 py-1 text-caption text-muted backdrop-blur">{caption}</span>
            </div>

            {/* Optional flat artwork, floating like an Endless Tools window */}
            <AnimatePresence>
              {showArtwork && (
                <motion.div
                  key="artwork"
                  initial={{ opacity: 0, x: -24, scale: 0.97 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -24, scale: 0.97 }}
                  transition={smooth}
                  className="absolute top-2 bottom-2 left-2 z-10 hidden w-[min(340px,28vw)] lg:flex"
                >
                  <FloatingWindow title="Flat artwork" className="w-full">
                    <div className="canvas-grid absolute inset-0" />
                    <ArtworkView />
                  </FloatingWindow>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Phones and tablets: settings as a bottom sheet */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...smooth, delay: 0.1 }}
              className="absolute inset-x-2 bottom-2 z-20 lg:hidden"
            >
              <InspectorSheet onAddArt={picker.open} />
            </motion.div>
          </div>

          {/* Desktop: every sticker control in one docked panel */}
          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...smooth, delay: 0.1 }}
            className="hidden shrink-0 p-2 pl-0 lg:block"
          >
            <InspectorPanel onAddArt={picker.open} onSave={openSave} />
          </motion.div>
        </div>

        <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
          <SaveDialog />
        </Dialog>
        <DropZone onError={setToast} />
        <Toast message={toast} onDone={clearToast} />
      </div>
    </TooltipProvider>
    </MotionConfig>
  );
}
