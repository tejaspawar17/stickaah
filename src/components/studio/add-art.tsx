"use client";

import * as React from "react";
import { useEditor } from "@/lib/editor-store";

export const ACCEPT = "image/png,image/jpeg,image/webp";
const MAX_BYTES = 15 * 1024 * 1024;

/** Turns a picked or dropped file into the sticker art. Returns an error message, if any. */
export function useAddArt() {
  const setArt = useEditor((s) => s.setArt);
  return React.useCallback(
    (file: File | undefined | null): string | null => {
      if (!file) return null;
      if (!ACCEPT.split(",").includes(file.type)) return "Use a PNG, JPG or WebP image.";
      if (file.size > MAX_BYTES) return "That image is over 15 MB. Try a smaller one.";
      setArt(URL.createObjectURL(file), file.name);
      return null;
    },
    [setArt],
  );
}

/** A hidden file input plus a function that opens it. */
export function useArtPicker(onError: (msg: string) => void) {
  const addArt = useAddArt();
  const ref = React.useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept={ACCEPT}
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        const err = addArt(e.target.files?.[0]);
        if (err) onError(err);
        e.target.value = "";
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

/** Full-screen drop target that appears while a file is dragged over the page. */
export function DropZone({ onError }: { onError: (msg: string) => void }) {
  const addArt = useAddArt();
  const [over, setOver] = React.useState(false);
  React.useEffect(() => {
    let depth = 0;
    const hasFile = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFile(e)) return;
      depth++;
      setOver(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => hasFile(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      const err = addArt(e.dataTransfer?.files[0]);
      if (err) onError(err);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", overFn);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", overFn);
      window.removeEventListener("drop", drop);
    };
  }, [addArt, onError]);
  if (!over) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/40 p-6 backdrop-blur-sm animate-in fade-in-0 duration-200">
      <div className="grid h-full w-full place-items-center rounded-[var(--radius-xl)] border-2 border-dashed border-accent/70">
        <div className="text-center">
          <div className="font-[family-name:var(--font-display)] text-title-2">Drop to make a sticker</div>
          <div className="text-footnote text-muted">PNG with a transparent background works best</div>
        </div>
      </div>
    </div>
  );
}
