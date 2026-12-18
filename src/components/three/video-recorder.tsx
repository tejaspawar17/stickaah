"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useEditor } from "@/lib/editor-store";
import { SPIN_SECONDS, SPIN_TURNS, TILT_LOOP_SECONDS, VIDEO_FPS, VIDEO_SIZES, useVideo, videoMotion } from "@/lib/video-export";

const tick = () => new Promise((r) => setTimeout(r, 0));

/**
 * Lives inside the 3D canvas. When asked, it pauses the live loop, resizes
 * the drawing buffer to the video size (the page layout stays put), steps
 * the scene one frame at a time on a fixed clock and encodes each frame.
 * Fixed steps mean no dropped frames and a clip that loops exactly.
 */
export function VideoRecorder({ kind }: { kind: "tilt" | "spin" }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const controls = useThree((s) => s.controls) as (THREE.EventDispatcher & { autoRotate?: boolean; target?: THREE.Vector3; update?: () => void }) | null;
  const setFrameloop = useThree((s) => s.setFrameloop);
  const advance = useThree((s) => s.advance);
  const register = useVideo((s) => s.register);

  React.useEffect(() => {
    register(async (sizeId, onProgress) => {
      const size = VIDEO_SIZES[sizeId];
      const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, QUALITY_HIGH, canEncodeVideo } = await import("mediabunny");
      if (typeof VideoEncoder === "undefined" || !(await canEncodeVideo("avc", { width: size.w, height: size.h }))) {
        throw new Error("no-mp4");
      }
      const cam = camera as THREE.PerspectiveCamera;
      const before = {
        pixelRatio: gl.getPixelRatio(),
        size: gl.getSize(new THREE.Vector2()),
        aspect: cam.aspect,
        zoom: cam.zoom,
        position: cam.position.clone(),
        quaternion: cam.quaternion.clone(),
        autoRotate: controls?.autoRotate,
      };
      const seconds = kind === "tilt" ? TILT_LOOP_SECONDS : SPIN_SECONDS * SPIN_TURNS;
      const frames = Math.round(seconds * VIDEO_FPS);

      // A 2D copy of each frame: the WebGL buffer is cleared once the browser shows it
      const copy = document.createElement("canvas");
      copy.width = size.w;
      copy.height = size.h;
      const cctx = copy.getContext("2d")!;
      // The 3D view is see-through over the page; MP4 has no transparency, so lay it on the page colour
      const background = getComputedStyle(document.documentElement).getPropertyValue("--surface-base").trim() || "#0a0a0a";
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
      const source = new CanvasSource(copy, { codec: "avc", bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
      output.addVideoTrack(source, { frameRate: VIDEO_FPS });

      // Finish editing a sticker first, so its ring and toolbar stay out of the clip
      if (useEditor.getState().bombSelected !== null) {
        useEditor.getState().setBombSelected(null);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      setFrameloop("never");
      await tick();
      try {
        await output.start();
        gl.setPixelRatio(1);
        gl.setSize(size.w, size.h, false);
        cam.aspect = size.w / size.h;
        if (controls) controls.autoRotate = false;
        videoMotion.active = true;
        // Frame the subject for the video's shape: everything the clip shows,
        // over the whole loop, fills about 80% of the frame
        const box = new THREE.Box3();
        for (let k = 0; k < 16; k++) {
          videoMotion.phase = k / 16;
          advance(k / VIDEO_FPS);
          scene.traverseVisible((o) => {
            if ((o as THREE.Mesh).isMesh && o.name !== "contact-shadows" && o.parent?.name !== "contact-shadows") box.expandByObject(o);
          });
        }
        if (!box.isEmpty()) {
          cam.zoom = 1;
          if (kind === "spin") cam.lookAt(box.getCenter(new THREE.Vector3()));
          cam.updateMatrixWorld();
          const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
          let zoom = Infinity;
          for (let c = 0; c < 8; c++) {
            const p = new THREE.Vector3(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z);
            p.applyMatrix4(cam.matrixWorldInverse);
            const z = Math.max(1e-3, -p.z);
            if (Math.abs(p.x) > 1e-6) zoom = Math.min(zoom, (0.8 * z * tan * cam.aspect) / Math.abs(p.x));
            if (Math.abs(p.y) > 1e-6) zoom = Math.min(zoom, (0.8 * z * tan) / Math.abs(p.y));
          }
          if (Number.isFinite(zoom)) cam.zoom = zoom;
        }
        cam.updateProjectionMatrix();
        for (let i = 0; i < frames; i++) {
          const phase = i / frames;
          videoMotion.phase = phase;
          advance(i / VIDEO_FPS);
          cctx.fillStyle = background;
          cctx.fillRect(0, 0, size.w, size.h);
          cctx.drawImage(gl.domElement, 0, 0, size.w, size.h);
          await source.add(i / VIDEO_FPS, 1 / VIDEO_FPS);
          onProgress((i + 1) / frames);
          if (i % 4 === 0) await tick();
        }
        await output.finalize();
        const buffer = (output.target as InstanceType<typeof BufferTarget>).buffer;
        if (!buffer) throw new Error("The video came out empty");
        return new Blob([buffer], { type: "video/mp4" });
      } finally {
        videoMotion.active = false;
        if (output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => {});
        gl.setPixelRatio(before.pixelRatio);
        gl.setSize(before.size.x, before.size.y, false);
        cam.aspect = before.aspect;
        cam.zoom = before.zoom;
        cam.position.copy(before.position);
        cam.quaternion.copy(before.quaternion);
        cam.updateProjectionMatrix();
        if (controls && before.autoRotate !== undefined) controls.autoRotate = before.autoRotate;
        setFrameloop("always");
      }
    });
    return () => register(null);
  }, [gl, camera, scene, controls, setFrameloop, advance, register, kind]);
  return null;
}
