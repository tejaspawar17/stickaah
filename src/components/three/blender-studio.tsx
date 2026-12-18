"use client";

/**
 * The sticker-bomb Object view, rebuilt from Tejas's Blender "Step-up" scenes.
 *
 * Each model is exported with scripts/blender/export_bomb_model.py into
 * public/models/<id>.glb plus <id>.json (camera, lights, world, spin axis).
 * Here we copy that studio exactly: the same camera, the three soft boxes as
 * rectangle lights, the far point light, the grey world, one bounce of light
 * from the (hidden) backdrop, and Blender's AgX High Contrast colour through a
 * lookup table baked in Blender. The model then turns 360° on its own axis
 * with ease-in-out, stickers and all, over Stickaah's own dark background.
 */

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { SPIN_TURNS, videoMotion } from "@/lib/video-export";
import { useGLTF } from "@react-three/drei";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { useEditor, type BombObject } from "@/lib/editor-store";
import { placeStickers } from "@/lib/sticker-placement";

type Vec3 = [number, number, number];
type StudioInfo = {
  camera: {
    matrix: number[][];
    lens: number;
    sensor: number;
    res: [number, number];
  };
  lights: {
    name: string;
    type: "AREA" | "POINT" | "SUN" | "SPOT";
    energy: number;
    color: Vec3;
    pos: Vec3;
    quat: [number, number, number, number];
    size: [number, number] | null;
  }[];
  world: Vec3;
  axis: Vec3;
  pivot: Vec3;
  size: Vec3;
  backdrop: boolean;
};

/** Light strengths, calibrated once against Cycles on the lime; the other models matched with the same numbers. */
const AREA_K = 0.6; // area light: radiance = P / (pi * A)
const POINT_K = 1.5; // point light: intensity = P / (4 pi)
const BOUNCE = 0.7; // one bounce from the backdrop, as reflections + fill
/**
 * The spin from Tejas's Step-up-cone-rotation.blend: 360° from frame 1 to 60
 * at 24 fps with Blender's default auto-clamped keys (= smoothstep), looping.
 * Frame 60 and frame 1 are the same pose, so it holds for one frame.
 */
const TURN_S = 59 / 24;
const REST_S = 1 / 24;
const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** Small fixes for Blender nodes glTF can't carry. */
const FIXES: Partial<
  Record<BombObject, (m: THREE.MeshStandardMaterial) => void>
> = {
  // Cone: roughness = Map Range(colour image) 0.45..0.70
  cone: (m) => {
    m.roughnessMap = null;
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = 0.45 + 0.25 * dot(texture2D(map, vMapUv).rgb, vec3(0.2126, 0.7152, 0.0722));",
      );
    };
  },
  // Barrier: a Bump node fed by the colour image, on top of the normal map
  barrier: (m) => {
    m.bumpMap = m.map;
    m.bumpScale = 0.15;
  },
};

/** Blender Z-up to three.js Y-up */
const Z_UP = new THREE.Matrix4().set(
  1,
  0,
  0,
  0,
  0,
  0,
  1,
  0,
  0,
  -1,
  0,
  0,
  0,
  0,
  0,
  1,
);
const toY = (v: Vec3) => new THREE.Vector3(...v).applyMatrix4(Z_UP);

const infoCache = new Map<string, Promise<StudioInfo>>();
function useInfo(object: BombObject) {
  let p = infoCache.get(object);
  if (!p) {
    p = fetch(`/models/${object}.json`).then((r) => r.json());
    infoCache.set(object, p);
  }
  return React.use(p);
}

/** Blender's view transform + look as a 48³ table over a log2 shaper (scripts/blender/bake_view_lut.py). */
const LUT_N = 48;
let lutPromise: Promise<THREE.Data3DTexture> | null = null;
function loadLut() {
  lutPromise ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext("2d")!;
      x.drawImage(img, 0, 0);
      const px = x.getImageData(0, 0, img.width, img.height).data;
      const d = new Uint8Array(LUT_N ** 3 * 4);
      for (let b = 0; b < LUT_N; b++)
        for (let g = 0; g < LUT_N; g++)
          for (let r = 0; r < LUT_N; r++) {
            const si = ((LUT_N - 1 - g) * img.width + b * LUT_N + r) * 4;
            const di = (r + LUT_N * (g + LUT_N * b)) * 4;
            d[di] = px[si];
            d[di + 1] = px[si + 1];
            d[di + 2] = px[si + 2];
            d[di + 3] = 255;
          }
      const t = new THREE.Data3DTexture(d, LUT_N, LUT_N, LUT_N);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      resolve(t);
    };
    img.onerror = reject;
    img.src = "/models/agx-high-contrast-lut.png";
  });
  return lutPromise;
}

const OUTPUT_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler2D tScene;
uniform sampler3D tLut;
varying vec2 vUv;
void main() {
  vec4 s = texture2D(tScene, vUv);
  vec3 c = max(s.rgb, 0.0);
  if (s.a > 0.001) c /= s.a;
  vec3 x = clamp((log2(max(c, 1e-7) / 0.18) + 12.0) / 24.0, 0.0, 1.0);
  x = x * ${((LUT_N - 1) / LUT_N).toFixed(6)} + ${(0.5 / LUT_N).toFixed(6)};
  vec3 o = texture(tLut, x).rgb;
  float a = clamp(s.a, 0.0, 1.0);
  gl_FragColor = vec4(o * a, a); // premultiplied over the page background
}`;

/** Renders the scene in linear light, then applies the Blender colour look on the way to the screen. */
function BlenderColour() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const lut = React.use(loadLut());
  const pass = React.useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    const material = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: target.texture }, tLut: { value: lut } },
      vertexShader:
        "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: OUTPUT_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return {
      target,
      scene,
      camera: new THREE.OrthographicCamera(),
      material,
      quad,
    };
  }, [lut]);
  React.useEffect(() => {
    pass.target.setSize(
      Math.round(size.width * dpr),
      Math.round(size.height * dpr),
    );
  }, [pass, size, dpr]);
  const buffer = React.useMemo(() => new THREE.Vector2(), []);
  const videoTarget = React.useRef<THREE.WebGLRenderTarget | null>(null);
  React.useEffect(() => () => videoTarget.current?.dispose(), []);
  React.useEffect(
    () => () => {
      pass.target.dispose();
      pass.material.dispose();
      pass.quad.geometry.dispose();
    },
    [pass],
  );
  // The pass is a long-lived three.js object, pointed at the right target each frame
  /* eslint-disable react-hooks/immutability */
  useFrame(({ scene, camera }) => {
    // A video export renders at its own size: it gets a target of its own,
    // so the live one is left exactly as it was
    gl.getDrawingBufferSize(buffer);
    let target = pass.target;
    if (videoMotion.active && (target.width !== buffer.x || target.height !== buffer.y)) {
      if (!videoTarget.current || videoTarget.current.width !== buffer.x || videoTarget.current.height !== buffer.y) {
        videoTarget.current?.dispose();
        videoTarget.current = new THREE.WebGLRenderTarget(buffer.x, buffer.y, { type: THREE.HalfFloatType, samples: 4 });
      }
      target = videoTarget.current;
    } else if (videoTarget.current) {
      videoTarget.current.dispose();
      videoTarget.current = null;
    }
    pass.material.uniforms.tScene.value = target.texture;
    const clear = gl.getClearAlpha();
    gl.setClearAlpha(0);
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(pass.scene, pass.camera);
    gl.setClearAlpha(clear);
  }, 1);
  /* eslint-enable react-hooks/immutability */
  return null;
}

/** Blender's camera, kept wide enough on narrow screens that the model always fits. */
function BlenderCamera({ info }: { info: StudioInfo }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  // The camera is a long-lived three.js object, set in place
  /* eslint-disable react-hooks/immutability */
  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4().set(
      ...(info.camera.matrix.flat() as Parameters<THREE.Matrix4["set"]>),
    );
    Z_UP.clone()
      .multiply(m)
      .decompose(camera.position, camera.quaternion, camera.scale);
    const [rx, ry] = info.camera.res;
    const tanV0 = (info.camera.sensor * (ry / rx)) / 2 / info.camera.lens; // sensor fit AUTO = horizontal on landscape
    const tanH0 = (tanV0 * rx) / ry;
    const aspect = size.width / size.height;
    // Keep at least the middle half of Blender's frame across, and all of its height
    const tanV = Math.max(tanV0, (0.5 * tanH0) / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanV));
    camera.near = 0.05;
    camera.far = 100;
    camera.updateProjectionMatrix();
  }, [camera, info, size]);
  /* eslint-enable react-hooks/immutability */
  return null;
}

function BlenderLights({ info }: { info: StudioInfo }) {
  const lights = React.useMemo(() => {
    RectAreaLightUniformsLib.init();
    return info.lights.map((L) => {
      const col = new THREE.Color(...L.color);
      let l: THREE.Light;
      if (L.type === "AREA" && L.size) {
        const [w, h] = L.size;
        l = new THREE.RectAreaLight(
          col,
          (AREA_K * L.energy) / (Math.PI * w * h),
          w,
          h,
        );
      } else {
        l = new THREE.PointLight(
          col,
          (POINT_K * L.energy) / (4 * Math.PI),
          0,
          2,
        );
      }
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...L.pos),
        new THREE.Quaternion(...L.quat),
        new THREE.Vector3(1, 1, 1),
      );
      Z_UP.clone()
        .multiply(m)
        .decompose(l.position, l.quaternion, new THREE.Vector3());
      return l;
    });
  }, [info]);
  const w = info.world;
  return (
    <>
      {/* The grey world: uniform light of radiance w, i.e. irradiance pi * w */}
      <ambientLight
        color={new THREE.Color(w[0], w[1], w[2]).multiplyScalar(Math.PI)}
        intensity={1}
      />
      {lights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </>
  );
}

export type StickerLook = {
  texture: THREE.Texture;
  aspect: number;
  props: Partial<THREE.MeshPhysicalMaterialParameters>;
  variant: string;
};

function BlenderModel({
  object,
  info,
  sticker,
}: {
  object: BombObject;
  info: StudioInfo;
  sticker: StickerLook;
}) {
  const gltf = useGLTF(`/models/${object}.glb`, false, false);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const pivotRef = React.useRef<THREE.Group>(null);
  const [decals, setDecals] = React.useState<THREE.BufferGeometry[]>([]);
  const [model, setModel] = React.useState<{
    meshes: THREE.Mesh[];
    pivot: THREE.Group;
  } | null>(null);

  const axis = React.useMemo(
    () =>
      toY(info.axis)
        .sub(toY([0, 0, 0]))
        .normalize(),
    [info],
  );
  const pivotAt = React.useMemo(() => toY(info.pivot), [info]);

  // The scene is a long-lived three.js object: the model, backdrop and environment are set in place
  /* eslint-disable react-hooks/immutability */
  React.useLayoutEffect(() => {
    const pivot = pivotRef.current!;
    // A fresh copy each time, so re-running this (strict mode, hot reload) starts clean
    const root = gltf.scene.clone(true);
    const backdrop: THREE.Object3D[] = [];
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const mesh = o as THREE.Mesh;
      if (mesh.name.startsWith("Plane")) {
        backdrop.push(mesh);
        return;
      }
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      FIXES[object]?.(m);
      mesh.material = m;
      meshes.push(mesh);
    });
    pivot.rotation.set(0, 0, 0);
    pivot.position.copy(pivotAt);
    scene.add(root);
    root.updateMatrixWorld(true);
    pivot.updateMatrixWorld(true);
    // The backdrop stays put (and unseen); the model goes on the spinning pivot
    const backGroup = new THREE.Group();
    scene.add(backGroup);
    backdrop.forEach((b) => backGroup.attach(b));
    meshes.forEach((m) => pivot.attach(m));
    scene.remove(root);

    // One bounce of light: what the model would see of the lit backdrop, captured once
    meshes.forEach((m) => (m.visible = false));
    pivot.visible = false;
    const cube = new THREE.WebGLCubeRenderTarget(256, {
      type: THREE.HalfFloatType,
    });
    const cc = new THREE.CubeCamera(0.05, 50, cube);
    cc.position.copy(pivotAt);
    scene.add(cc);
    cc.update(gl, scene);
    scene.remove(cc);
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromCubemap(cube.texture).texture;
    cube.dispose();
    pm.dispose();
    pivot.visible = true;
    meshes.forEach((m) => (m.visible = true));
    backdrop.forEach((b) => (b.visible = false));
    const prev = { env: scene.environment, k: scene.environmentIntensity };
    scene.environment = env;
    scene.environmentIntensity = BOUNCE;

    setModel({ meshes, pivot });

    return () => {
      setModel(null);
      scene.remove(backGroup);
      meshes.forEach((m) => {
        pivot.remove(m);
        (m.material as THREE.Material).dispose();
      });
      scene.environment = prev.env;
      scene.environmentIntensity = prev.k;
      env.dispose();
    };
  }, [gltf, object, scene, gl, pivotAt]);
  /* eslint-enable react-hooks/immutability */

  // Stickers: laid out at Blender's exact pose, again whenever the sliders or the art's shape change
  const count = useEditor((st) => st.stickerCount);
  const sizeMix = useEditor((st) => st.stickerSizeMix);
  const aspect = sticker.aspect;
  React.useEffect(() => {
    if (!model) return;
    let geos: THREE.BufferGeometry[] = [];
    // Wait for a slider to rest first: laying the stickers takes a moment
    const t = setTimeout(() => {
      const { meshes, pivot } = model;
      const q = pivot.quaternion.clone();
      pivot.quaternion.identity();
      pivot.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const laid = placeStickers(meshes, camera, pivotAt, axis, { count, sizeMix: sizeMix / 100, aspect });
      const toPivot = pivot.matrixWorld.clone().invert();
      geos = laid.map((d) => d.geometry.applyMatrix4(toPivot));
      pivot.quaternion.copy(q);
      setDecals(geos);
    }, 200);
    return () => {
      clearTimeout(t);
      geos.forEach((g) => g.dispose());
    };
    // the texture itself updates in place; only its shape (aspect) moves the stickers
  }, [model, camera, pivotAt, axis, count, sizeMix, aspect]);

  const start = React.useRef<number | null>(null);
  useFrame(({ clock }) => {
    const pivot = pivotRef.current;
    if (!pivot) return;
    start.current ??= clock.elapsedTime;
    // Recording a video: the same turns, timed by the clip instead of the clock
    const t = videoMotion.active
      ? ((videoMotion.phase * SPIN_TURNS) % 1) * (TURN_S + REST_S)
      : (clock.elapsedTime - start.current) % (TURN_S + REST_S);
    const k = t < TURN_S ? easeInOut(t / TURN_S) : 1;
    pivot.quaternion.setFromAxisAngle(axis, k * Math.PI * 2);
  });

  return (
    <group ref={pivotRef}>
      {decals.map((g, i) => (
        <mesh key={`${object}-${i}`} geometry={g} renderOrder={1}>
          <meshPhysicalMaterial
            key={sticker.variant}
            map={sticker.texture}
            transparent
            alphaTest={0.5}
            polygonOffset
            polygonOffsetFactor={-10 - i}
            {...sticker.props}
          />
        </mesh>
      ))}
    </group>
  );
}

export function BlenderStudio({
  object,
  sticker,
}: {
  object: BombObject;
  sticker: StickerLook;
}) {
  const info = useInfo(object);
  return (
    <>
      <BlenderCamera info={info} />
      <BlenderLights info={info} />
      <BlenderModel
        key={object}
        object={object}
        info={info}
        sticker={sticker}
      />
      <BlenderColour />
    </>
  );
}
