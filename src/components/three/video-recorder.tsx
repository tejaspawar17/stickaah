"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { SPIN_SECONDS, SPIN_TURNS, TILT_LOOP_SECONDS, VIDEO_FPS, VIDEO_SIZES, smoothstep, useVideo, videoMotion } from "@/lib/video-export";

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
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
      const source = new CanvasSource(copy, { codec: "avc", bitrate: QUALITY_HIGH, keyFrameInterval: 1 });
      output.addVideoTrack(source, { frameRate: VIDEO_FPS });

      setFrameloop("never");
      await tick();
      try {
        await output.start();
        gl.setPixelRatio(1);
        gl.setSize(size.w, size.h, false);
        cam.aspect = size.w / size.h;
        if (controls) controls.autoRotate = false;
        const radius = Math.hypot(before.position.x, before.position.z);
        const startAngle = Math.atan2(before.position.x, before.position.z);
        videoMotion.active = true;
        videoMotion.phase = 0;
        advance(0);
        // Frame the subject for the video's shape: the sticker (or the whole
        // object, whichever way it turns) fills about 80% of the frame
        const box = new THREE.Box3();
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.visible || o.name === "contact-shadows" || o.parent?.name === "contact-shadows") return;
          box.expandByObject(m);
        });
        if (!box.isEmpty()) {
          const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
          const dist = cam.position.distanceTo(box.getCenter(new THREE.Vector3()));
          let halfW: number, halfH: number;
          if (kind === "spin") halfW = halfH = box.getBoundingSphere(new THREE.Sphere()).radius * 0.95;
          else {
            const s = box.getSize(new THREE.Vector3());
            halfW = s.x / 2;
            halfH = s.y / 2;
          }
          cam.zoom = 0.8 * dist * tan * Math.min(cam.aspect / halfW, 1 / halfH);
        }
        cam.updateProjectionMatrix();
        for (let i = 0; i < frames; i++) {
          const phase = i / frames;
          videoMotion.phase = phase;
          if (kind === "spin") {
            // One eased turn after another, like the Blender file, orbiting the camera
            const turns = phase * SPIN_TURNS;
            const turn = Math.floor(turns);
            const a = startAngle + (turn + smoothstep(turns - turn)) * Math.PI * 2;
            cam.position.set(Math.sin(a) * radius, before.position.y, Math.cos(a) * radius);
            cam.lookAt(controls?.target ?? new THREE.Vector3());
          }
          advance(i / VIDEO_FPS);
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
