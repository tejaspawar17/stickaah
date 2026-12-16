"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import { ShaderChunk } from "three";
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
      // The path tracer still includes a shader chunk that newer three removed.
      // Its cube-to-flat step never calls anything from it, so an empty one is enough.
      const chunks = ShaderChunk as unknown as Record<string, string>;
      chunks.cube_uv_reflection_fragment ??= "";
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
        pt.setScene(scene, camera);
        // Present in the library, missing from its types
        const compiling = () => (pt as unknown as { isCompiling: boolean }).isCompiling;
        // The path tracing shader is big; some graphics chips take half a
        // minute or more to compile it, so wait for that before sampling
        const compileStart = performance.now();
        while (compiling() && performance.now() - compileStart < 180_000) {
          pt.renderSample();
          await new Promise((r) => setTimeout(r, 100));
        }
        if (compiling()) throw new Error("The graphics chip took too long to prepare the render");
        const started = performance.now();
        let guard = 0;
        while (pt.samples < samples && guard++ < samples * 8) {
          pt.renderSample();
          onProgress(Math.min(1, pt.samples / samples));
          if (pt.samples >= samples || performance.now() - started > 90_000) break;
          await frame();
        }
        // Copy the canvas in the same task as the last sample, before the
        // browser clears the WebGL drawing buffer
        pt.renderSample();
        if (pt.samples < 1) throw new Error("No samples were rendered");
        const src = gl.domElement;
        const out = document.createElement("canvas");
        out.width = src.width;
        out.height = src.height;
        out.getContext("2d")!.drawImage(src, 0, 0);
        // Kept for checking a render from the browser console
        (window as unknown as { __hqInfo: object }).__hqInfo = {
          samples: pt.samples,
          compiling: compiling(),
          steps: guard,
          compileMs: Math.round(started - compileStart),
          ms: Math.round(performance.now() - started),
          size: [out.width, out.height],
        };
        return await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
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
