"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import { useHq } from "@/lib/hq-render";

// A timer rather than an animation frame, so the render keeps going in a background tab
const frame = () => new Promise((r) => setTimeout(r, 0));

/**
 * Lives inside the 3D canvas. When asked, it pauses the live loop, path
 * traces the current view for the given number of samples, grabs the image
 * and hands the live view back. The library loads only when first used.
 */
export function HqRenderer() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const register = useHq((s) => s.register);

  React.useEffect(() => {
    register(async (samples, onProgress) => {
      const { WebGLPathTracer } = await import("three-gpu-pathtracer");
      setFrameloop("never");
      await frame();
      // Contact shadows are a screen trick; the path tracer makes real shadows
      const hidden = scene.getObjectsByProperty("name", "contact-shadows");
      hidden.forEach((o) => (o.visible = false));
      const pt = new WebGLPathTracer(gl);
      try {
        pt.renderDelay = 0;
        pt.fadeDuration = 0;
        pt.minSamples = 0;
        pt.bounces = 6;
        pt.filterGlossyFactor = 0.4;
        pt.tiles.set(2, 2);
        pt.textureSize.set(2048, 2048);
        await pt.setSceneAsync(scene, camera);
        let blob: Blob | null = null;
        while (pt.samples < samples) {
          pt.renderSample();
          onProgress(Math.min(1, pt.samples / samples));
          if (pt.samples >= samples) {
            // Read the canvas in the same task as the last sample
            blob = await new Promise<Blob | null>((r) => gl.domElement.toBlob(r, "image/png"));
            break;
          }
          await frame();
        }
        return blob;
      } finally {
        pt.dispose();
        hidden.forEach((o) => (o.visible = true));
        setFrameloop("always");
      }
    });
    return () => register(null);
  }, [gl, scene, camera, setFrameloop, register]);
  return null;
}
