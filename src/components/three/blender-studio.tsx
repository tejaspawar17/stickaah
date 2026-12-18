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
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { SPIN_TURNS, videoMotion } from "@/lib/video-export";
import { Html, useGLTF } from "@react-three/drei";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { useEditor, type BombObject } from "@/lib/editor-store";
import { clearOf, layDecal, mainMesh, placeStickers, type Spot } from "@/lib/sticker-placement";
import { ArrowClockwiseIcon, ArrowsOutCardinalIcon, ArrowsOutSimpleIcon, CheckIcon, TrashIcon } from "@phosphor-icons/react";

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
  const size = useThree((s) => s.size);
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

  // Stickers: laid out at Blender's exact pose, again whenever the sliders,
  // the art's shape or the Shuffle seed change. Each one can then be edited.
  const count = useEditor((st) => st.stickerCount);
  const sizeMix = useEditor((st) => st.stickerSizeMix);
  const seed = useEditor((st) => st.bombSeed);
  const addTick = useEditor((st) => st.bombAddTick);
  const selected = useEditor((st) => st.bombSelected);
  const select = useEditor((st) => st.setBombSelected);
  const aspect = sticker.aspect;
  const [stickers, setStickers] = React.useState<Placed[]>([]);
  const stickersRef = React.useRef(stickers);
  React.useLayoutEffect(() => {
    stickersRef.current = stickers;
  }, [stickers]);
  const nextId = React.useRef(1);

  /** Runs `fn` with the model in its resting pose (spots are kept in that pose). */
  const atRest = React.useCallback(
    <T,>(fn: () => T): T => {
      const pivot = pivotRef.current!;
      const q = pivot.quaternion.clone();
      pivot.quaternion.identity();
      pivot.updateMatrixWorld(true);
      try {
        return fn();
      } finally {
        pivot.quaternion.copy(q);
        pivot.updateMatrixWorld(true);
      }
    },
    [],
  );
  /** Spots live in the pivot's own space; the decal maths works in the world at rest. */
  const lay = React.useCallback(
    (spot: Spot, size = spot.size) => {
      if (!model) return null;
      const main = mainMesh(model.meshes);
      return atRest(() => {
        const world: Spot = { ...spot, size, point: spot.point.clone().add(pivotAt) };
        const r = layDecal(main, world, aspect, axis);
        r.geometry.translate(-pivotAt.x, -pivotAt.y, -pivotAt.z);
        return r;
      });
    },
    [model, atRest, pivotAt, aspect, axis],
  );

  React.useEffect(() => {
    if (!model) return;
    let laidOut: Placed[] = [];
    // Wait for a slider to rest first: laying the stickers takes a moment
    const t = setTimeout(() => {
      const { meshes } = model;
      camera.updateMatrixWorld(true);
      const laid = atRest(() => placeStickers(meshes, camera, pivotAt, axis, { count, sizeMix: sizeMix / 100, aspect, seed }));
      laidOut = laid.map((d) => ({
        id: nextId.current++,
        spot: { ...d.spot, point: d.spot.point.clone().sub(pivotAt) },
        geometry: d.geometry.translate(-pivotAt.x, -pivotAt.y, -pivotAt.z),
      }));
      select(null);
      setStickers(laidOut);
    }, 200);
    return () => {
      clearTimeout(t);
      laidOut.forEach((d) => d.geometry.dispose());
    };
    // the texture itself updates in place; only its shape (aspect) moves the stickers
  }, [model, camera, pivotAt, axis, count, sizeMix, aspect, seed, atRest, select]);

  // "Add sticker": one more, mid-sized, on the best free spot
  const lastAdd = React.useRef(addTick);
  React.useEffect(() => {
    if (addTick === lastAdd.current || !model) return;
    lastAdd.current = addTick;
    const have = stickersRef.current;
    const sizes = have.map((d) => d.spot.size).sort((p, q) => p - q);
    const size = sizes.length ? sizes[Math.floor(sizes.length / 2)] : undefined;
    const existing = have.map((d) => ({ ...d.spot, point: d.spot.point.clone().add(pivotAt) }));
    const laid = atRest(() =>
      placeStickers(model.meshes, camera, pivotAt, axis, { count: 1, sizeMix: 0, aspect, seed: seed + addTick * 101, existing, fixedSize: size }),
    );
    if (!laid.length) return;
    const d = laid[0];
    const added: Placed = { id: nextId.current++, spot: { ...d.spot, point: d.spot.point.clone().sub(pivotAt) }, geometry: d.geometry.translate(-pivotAt.x, -pivotAt.y, -pivotAt.z) };
    setStickers((prev) => [...prev, added]);
    select(added.id);
  }, [addTick, model, camera, pivotAt, axis, aspect, seed, atRest, select]);

  // ---- editing one sticker ----
  const [mode, setMode] = React.useState<EditMode>("move");
  const [draft, setDraft] = React.useState<{ id: number; spot: Spot; geometry: THREE.BufferGeometry; ok: boolean } | null>(null);
  // The latest draft, kept in step by hand so drag events never see a stale one
  const draftRef = React.useRef<typeof draft>(null);
  const drag = React.useRef<{ id: number; x: number; y: number; spot: Spot; centre: THREE.Vector2; pending: boolean } | null>(null);
  const current = stickers.find((d) => d.id === selected) ?? null;

  // A selection ring: the same sticker laid a little bigger, under it
  const [ring, setRing] = React.useState<THREE.BufferGeometry | null>(null);
  // Lime wherever the (bigger) sticker would be; the sticker itself is drawn over it
  const ringMaterial = React.useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { map: { value: sticker.texture } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "uniform sampler2D map; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; gl_FragColor = vec4(0.62, 1.0, 0.04, 1.0); }",
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
      }),
    [sticker.texture],
  );
  React.useEffect(() => () => ringMaterial.dispose(), [ringMaterial]);
  React.useEffect(() => {
    const g = current ? (lay(current.spot, current.spot.size * 1.1)?.geometry ?? null) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- built from three.js geometry, outside React
    setRing(g);
    return () => g?.dispose();
  }, [current, lay]);

  const deleteSelected = React.useCallback(() => {
    const id = useEditor.getState().bombSelected;
    setStickers((prev) => {
      const gone = prev.find((d) => d.id === id);
      gone?.geometry.dispose();
      return prev.filter((d) => d.id !== id);
    });
    select(null);
  }, [select]);

  // Try a new spot for the sticker being dragged (at most once per frame)
  const tryDraft = React.useCallback(
    (id: number, spot: Spot) => {
      const res = lay(spot);
      if (!res) return;
      const others = stickersRef.current.filter((d) => d.id !== id).map((d) => d.spot);
      const ok = res.ok && clearOf(spot, others, aspect);
      draftRef.current?.geometry.dispose();
      draftRef.current = { id, spot, geometry: res.geometry, ok };
      setDraft(draftRef.current);
    },
    [lay, aspect],
  );

  const onDown = (e: ThreeEvent<PointerEvent>, d: Placed) => {
    if (videoMotion.active) return;
    e.stopPropagation();
    if (selected !== d.id) {
      select(d.id);
      setMode("move");
      return;
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const c = d.spot.point.clone().applyMatrix4(pivotRef.current!.matrixWorld).project(camera);
    drag.current = { id: d.id, x: e.clientX, y: e.clientY, spot: d.spot, centre: new THREE.Vector2(((c.x + 1) / 2) * size.width, ((1 - c.y) / 2) * size.height), pending: false };
  };

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const g = drag.current;
    if (!g || !model) return;
    e.stopPropagation();
    let spot: Spot | null = null;
    if (mode === "move") {
      const main = mainMesh(model.meshes);
      const hit = new THREE.Raycaster(e.ray.origin, e.ray.direction).intersectObject(main, false)[0];
      if (!hit?.face) return;
      const pivot = pivotRef.current!;
      const point = pivot.worldToLocal(hit.point.clone());
      const toLocal = pivot.getWorldQuaternion(new THREE.Quaternion()).invert();
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).applyQuaternion(toLocal).normalize();
      spot = { ...g.spot, point, normal };
    } else if (mode === "size") {
      const k = Math.exp(((e.clientX - g.x) - (e.clientY - g.y)) * 0.004);
      spot = { ...g.spot, size: THREE.MathUtils.clamp(g.spot.size * k, g.spot.size * 0.3, g.spot.size * 3) };
    } else {
      const rect = (e.nativeEvent.target as HTMLElement).getBoundingClientRect?.();
      const ox = rect ? rect.left : 0, oy = rect ? rect.top : 0;
      const a0 = Math.atan2(g.y - oy - g.centre.y, g.x - ox - g.centre.x);
      const a1 = Math.atan2(e.clientY - oy - g.centre.y, e.clientX - ox - g.centre.x);
      spot = { ...g.spot, spin: g.spot.spin - (a1 - a0) };
    }
    if (g.pending) {
      pendingSpot.current = spot;
      return;
    }
    g.pending = true;
    pendingSpot.current = spot;
    requestAnimationFrame(() => {
      g.pending = false;
      if (drag.current === g && pendingSpot.current) tryDraft(g.id, pendingSpot.current);
    });
  };
  const pendingSpot = React.useRef<Spot | null>(null);

  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    e.stopPropagation();
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    drag.current = null;
    pendingSpot.current = null;
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!d) return;
    if (!d.ok) {
      // It would be cut, stretched or overlap: back to the last good spot
      d.geometry.dispose();
      return;
    }
    setStickers((prev) =>
      prev.map((q) => {
        if (q.id !== d.id) return q;
        q.geometry.dispose();
        return { ...q, spot: d.spot, geometry: d.geometry };
      }),
    );
  };

  // Spin: paused while a sticker is selected, turning that sticker to face you
  const start = React.useRef<number | null>(null);
  const angle = React.useRef(0);
  const base = React.useRef(0);
  const facing = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!current) {
      facing.current = null;
      return;
    }
    // The angle about the spin axis that points this sticker at the camera
    const n = current.spot.normal.clone().projectOnPlane(axis);
    const pivotWorld = pivotRef.current!.getWorldPosition(new THREE.Vector3());
    const toCam = camera.getWorldPosition(new THREE.Vector3()).sub(pivotWorld).projectOnPlane(axis);
    if (n.lengthSq() < 1e-6 || toCam.lengthSq() < 1e-6) {
      facing.current = angle.current;
      return;
    }
    const want = Math.atan2(n.clone().cross(toCam).dot(axis), n.dot(toCam));
    const diff = THREE.MathUtils.euclideanModulo(want - angle.current + Math.PI, Math.PI * 2) - Math.PI;
    facing.current = angle.current + diff;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a different sticker is picked
  }, [current?.id, axis, camera]);

  useFrame(({ clock }, dt) => {
    const pivot = pivotRef.current;
    if (!pivot) return;
    if (videoMotion.active) {
      // Recording a video: the same turns, timed by the clip instead of the clock
      const t = ((videoMotion.phase * SPIN_TURNS) % 1) * (TURN_S + REST_S);
      pivot.quaternion.setFromAxisAngle(axis, (t < TURN_S ? easeInOut(t / TURN_S) : 1) * Math.PI * 2);
      start.current = null;
      return;
    }
    if (facing.current !== null) {
      angle.current = THREE.MathUtils.damp(angle.current, facing.current, 6, dt);
      start.current = null;
    } else {
      if (start.current === null) {
        start.current = clock.elapsedTime;
        base.current = angle.current;
      }
      const t = (clock.elapsedTime - start.current) % (TURN_S + REST_S);
      const k = t < TURN_S ? easeInOut(t / TURN_S) : 1;
      angle.current = base.current + k * Math.PI * 2;
    }
    pivot.quaternion.setFromAxisAngle(axis, angle.current);
  });

  const editing = current && !videoMotion.active;
  return (
    <group ref={pivotRef}>
      {stickers.map((d, i) => {
        const shown = draft?.id === d.id ? draft : null;
        return (
          <mesh
            key={d.id}
            geometry={shown?.geometry ?? d.geometry}
            renderOrder={2}
            onPointerDown={(e) => onDown(e, d)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerOver={() => (document.body.style.cursor = selected === d.id ? "grab" : "pointer")}
            onPointerOut={() => (document.body.style.cursor = "")}
          >
            <meshPhysicalMaterial
              key={sticker.variant}
              map={sticker.texture}
              transparent
              alphaTest={0.5}
              polygonOffset
              polygonOffsetFactor={-10 - i}
              {...sticker.props}
              // Always set, so the warning tint goes away again (a dropped prop would turn black)
              color={shown && !shown.ok ? "#ff8a8a" : (sticker.props.color ?? "#ffffff")}
            />
          </mesh>
        );
      })}
      {editing && ring && !draft && (
        <mesh geometry={ring} renderOrder={1} material={ringMaterial} />
      )}
      {editing && (
        <Html position={current.spot.point} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
          <StickerToolbar mode={mode} setMode={setMode} onDelete={deleteSelected} onDone={() => select(null)} invalid={draft ? !draft.ok : false} />
        </Html>
      )}
    </group>
  );
}

type EditMode = "move" | "size" | "rotate";
type Placed = { id: number; spot: Spot; geometry: THREE.BufferGeometry };

const TOOL_BTN =
  "flex cursor-pointer flex-col items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-[11px] leading-none text-[var(--text-secondary,#d4d4d4)] transition-colors hover:bg-white/10 hover:text-white [&_svg]:size-[18px]";

/** The little floating toolbar above the selected sticker. */
function StickerToolbar({
  mode,
  setMode,
  onDelete,
  onDone,
  invalid,
}: {
  mode: EditMode;
  setMode: (m: EditMode) => void;
  onDelete: () => void;
  onDone: () => void;
  invalid: boolean;
}) {
  const tools: [EditMode, string, React.ReactNode][] = [
    ["move", "Move", <ArrowsOutCardinalIcon key="m" />],
    ["size", "Size", <ArrowsOutSimpleIcon key="s" />],
    ["rotate", "Rotate", <ArrowClockwiseIcon key="r" />],
  ];
  const hint = invalid
    ? "It would be cut or stretched there"
    : mode === "move"
      ? "Drag the sticker over the surface"
      : mode === "size"
        ? "Drag right or up to grow it"
        : "Drag around the sticker to turn it";
  return (
    <div
      // Clicks here must not reach the 3D view (a "miss" there ends editing)
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto flex -translate-x-1/2 -translate-y-[calc(100%+56px)] flex-col items-center gap-1.5 select-none">
      <div role="toolbar" aria-label="Edit sticker" className="glass-thick flex items-center gap-0.5 rounded-[14px] p-1 shadow-[0_14px_30px_rgb(0_0_0/0.5)]">
        {tools.map(([m, label, icon]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`${TOOL_BTN} ${mode === m ? "bg-white/10 text-white shadow-[inset_0_0_0_1.5px_var(--chip-selected-ring)]" : ""}`}
          >
            {icon}
            {label}
          </button>
        ))}
        <button type="button" onClick={onDelete} className={`${TOOL_BTN} text-[#ff6b6b] hover:text-[#ff8a8a]`}>
          <TrashIcon />
          Delete
        </button>
        <span aria-hidden className="mx-0.5 h-8 w-px bg-white/10" />
        <button type="button" onClick={onDone} className={TOOL_BTN}>
          <CheckIcon />
          Done
        </button>
      </div>
      <span className={`rounded-full px-2.5 py-1 text-[11px] whitespace-nowrap backdrop-blur ${invalid ? "bg-[#ff4b4b]/20 text-[#ffb3b3]" : "bg-black/50 text-white/70"}`}>{hint}</span>
    </div>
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
