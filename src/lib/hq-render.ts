import { create } from "zustand";

/**
 * "High quality" export: the live view stays real-time, and on request the
 * same scene is path traced in the browser (light bouncing like Blender's
 * Cycles, via three-gpu-pathtracer) for a few seconds, then saved as a PNG.
 * The 3D canvas registers the renderer here; the Export window calls it.
 */
type HqState = {
  render: ((samples: number, onProgress: (p: number) => void) => Promise<Blob | null>) | null;
  register: (fn: HqState["render"]) => void;
};

export const useHq = create<HqState>((set) => ({
  render: null,
  register: (render) => set({ render }),
}));

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
