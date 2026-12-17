"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FINISHES, useEditor } from "@/lib/editor-store";
import { useSpring } from "@/lib/design-tokens";
import { buildVerb, useLoader } from "@/lib/build-status";
import { FINISH_LABEL, OBJECT_META } from "@/components/editor/editor-meta";
import { ArtworkView } from "./artwork-view";
import { DropZone, useArtPicker } from "./add-art";
import { Dock, TOOLS, ToolWindows, type ToolId } from "./tools";
import { FloatingWindow } from "./floating-window";
import { TopBar } from "./top-bar";

const StickerScene = dynamic(() => import("@/components/three/sticker-scene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-footnote text-subtle">Cutting your first sticker…</div>,
});

/** Keyboard: 1–7 finishes, ←/→ step through them, U/F/D/C/O/S toggle tool windows, V the view, A the artwork. */
function useShortcuts(toggle: (id: ToolId) => void) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest("input, textarea, [role=slider], [role=dialog], [role=menu]")) return;
      const s = useEditor.getState();
      const i = FINISHES.indexOf(s.finish);
      const tool = TOOLS.find((x) => x.key.toLowerCase() === e.key);
      if (/^[1-9]$/.test(e.key) && Number(e.key) <= FINISHES.length) s.setFinish(FINISHES[Number(e.key) - 1]);
      else if (e.key === "ArrowRight" && !t.closest("[role=radiogroup]")) s.setFinish(FINISHES[(i + 1) % FINISHES.length]);
      else if (e.key === "ArrowLeft" && !t.closest("[role=radiogroup]")) s.setFinish(FINISHES[(i - 1 + FINISHES.length) % FINISHES.length]);
      else if (e.key === "v") s.setView(s.view === "object" ? "sticker" : "object");
      else if (e.key === "a") s.toggleArtwork();
      else if (tool) toggle(tool.id);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
}

/** True below the lg breakpoint: tool windows become one sheet at a time. */
function usePhone() {
  const [phone, setPhone] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return phone;
}

/** The caption under the sticker; while a finish builds it names the step and shows progress. */
function Caption({ idle }: { idle: string }) {
  const { level, progress, finish } = useLoader();
  const busy = level !== "none";
  const pct = Math.round(progress * 100);
  return (
    <span
      role="status"
      aria-live="polite"
      className="flex min-w-0 flex-col gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-caption text-muted backdrop-blur data-[busy=true]:rounded-[var(--radius-md)] data-[busy=true]:px-3 data-[busy=true]:py-1.5"
      data-busy={busy}
    >
      {busy ? (
        <>
          <span className="flex min-w-[200px] items-center justify-between gap-4 text-foreground">
            <span>{buildVerb(finish)}…</span>
            {level === "full" && <span className="text-[var(--chip-selected-ring)] tabular-nums">{pct}%</span>}
          </span>
          {level === "full" && (
            <span aria-hidden className="block h-0.5 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-[var(--chip-selected-ring)]" style={{ width: `${pct}%` }} />
            </span>
          )}
        </>
      ) : (
        idle
      )}
    </span>
  );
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
  const picker = useArtPicker(setToast);
  const phone = usePhone();
  const [open, setOpen] = React.useState<Set<ToolId>>(() => new Set(["finish"]));
  // Desktop starts with the Adjust window open beside Finish, so Inflate is easy to find
  React.useEffect(() => {
    // Runs once after hydration (the server can't know the screen size)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (window.matchMedia("(min-width: 1024px)").matches) setOpen((prev) => new Set([...prev, "adjust"]));
  }, []);
  const toggle = React.useCallback(
    (id: ToolId) =>
      setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else {
          // One sheet at a time on phones
          if (window.matchMedia("(max-width: 1023px)").matches) next.clear();
          next.add(id);
        }
        return next;
      }),
    [],
  );
  const close = React.useCallback((id: ToolId) => setOpen((prev) => { const n = new Set(prev); n.delete(id); return n; }), []);
  useShortcuts(toggle);
  const smooth = useSpring("smooth");

  const caption =
    view === "object"
      ? `${OBJECT_META[object].label} · drag to spin`
      : `${FINISH_LABEL[finish]} · ${borderMm} mm border · move to tilt`;

  return (
    <MotionConfig reducedMotion="user">
    <TooltipProvider>
      <div className="dot-grid relative h-dvh overflow-hidden">
        {picker.input}

        {/* The sticker is the screen */}
        <main className="absolute inset-0 pt-[calc(var(--edge)+var(--bar-h)*2+var(--gap)*2)] pb-[calc(var(--edge)+var(--dock-h)+40px)] md:pt-[calc(var(--edge)+var(--bar-h)+var(--gap))]">
          <h1 className="sr-only">Stickaah sticker editor</h1>
          <motion.div key={view} className="h-full" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={smooth}>
            <StickerScene />
          </motion.div>
        </main>

        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--edge)+var(--dock-h)+var(--gap))] z-10 flex justify-center">
          <Caption idle={caption} />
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
              className="absolute top-[calc(var(--edge)+var(--bar-h)+var(--gap))] left-[var(--edge)] z-10 hidden h-[min(320px,36vh)] w-[288px] lg:flex"
            >
              <FloatingWindow title="Flat artwork" className="w-full">
                <div className="canvas-grid absolute inset-0" />
                <ArtworkView />
              </FloatingWindow>
            </motion.div>
          )}
        </AnimatePresence>

        <ToolWindows open={open} onClose={close} onAddArt={picker.open} phone={phone} />

        <motion.div className="pointer-events-none absolute inset-x-0 top-0 z-20" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...smooth, delay: 0.05 }}>
          <TopBar />
        </motion.div>
        <motion.div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-[var(--edge)] pb-[max(var(--edge),env(safe-area-inset-bottom))]"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...smooth, delay: 0.15 }}
        >
          <div className="pointer-events-auto">
            <Dock open={open} onToggle={toggle} />
          </div>
        </motion.div>
        <DropZone onError={setToast} />
        <Toast message={toast} onDone={clearToast} />
      </div>
    </TooltipProvider>
    </MotionConfig>
  );
}
