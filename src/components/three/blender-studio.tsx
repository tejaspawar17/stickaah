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
import { useGLTF } from "@react-three/drei";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";
import type { BombObject } from "@/lib/editor-store";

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
/** One turn, then a short rest, forever. */
const TURN_S = 4.5;
const REST_S = 1.2;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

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
  React.useEffect(
    () => () => {
      pass.target.dispose();
      pass.material.dispose();
      pass.quad.geometry.dispose();
    },
    [pass],
  );
  useFrame(({ scene, camera }) => {
    const clear = gl.getClearAlpha();
    gl.setClearAlpha(0);
    gl.setRenderTarget(pass.target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(pass.scene, pass.camera);
    gl.setClearAlpha(clear);
  }, 1);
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

type Spot = {
  mesh: THREE.Mesh;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  spin: number;
};

/**
 * Finds good places for stickers: visible, fairly flat spots spread over the
 * front as the camera sees it, plus a couple on the back for the spin.
 */
function findSpots(
  meshes: THREE.Mesh[],
  camera: THREE.Camera,
  pivot: THREE.Vector3,
  axis: THREE.Vector3,
  size: number,
  sticker: number,
) {
  const ray = new THREE.Raycaster();
  const found: { s: Spot; back: boolean }[] = [];
  let strict = true;
  let from = new THREE.Vector3();
  let right = new THREE.Vector3();
  let up = new THREE.Vector3();
  const isFlat = (hit: THREE.Intersection, n: THREE.Vector3) => {
    const dirs = strict ? 8 : 4;
    const reach = sticker * (strict ? 0.42 : 0.35);
    for (let d = 0; d < dirs; d++) {
      const a = (d / dirs) * Math.PI * 2;
      const p2 = hit.point
        .clone()
        .addScaledVector(right, Math.cos(a) * reach)
        .addScaledVector(up, Math.sin(a) * reach);
      ray.set(from, p2.sub(from).normalize());
      const h2 = ray.intersectObjects(meshes, false)[0];
      if (!h2?.face || h2.object !== hit.object) return false;
      const n2 = h2.face.normal
        .clone()
        .transformDirection(h2.object.matrixWorld);
      if (
        n2.dot(n) < (strict ? 0.75 : 0.45) ||
        Math.abs(h2.point.clone().sub(hit.point).dot(n)) >
          sticker * (strict ? 0.12 : 0.4)
      )
        return false;
    }
    return true;
  };
  const main = meshes.reduce((a, b) =>
    (a.geometry.attributes.position?.count ?? 0) >=
    (b.geometry.attributes.position?.count ?? 0)
      ? a
      : b,
  );
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const toEye = eye.clone().sub(pivot);
  // Strict first (truly flat spots); if a model has too few, accept gentler curves
  for (const pass of [true, false]) {
    strict = pass;
    if (!strict && found.length >= 4) break;
    if (!strict) found.length = 0;
    for (const back of [false, true]) {
      // the back = the camera turned half way round the model's own axis
      from = back
        ? pivot.clone().add(toEye.clone().applyAxisAngle(axis, Math.PI))
        : eye.clone();
      const fwd = pivot.clone().sub(from).normalize();
      right = new THREE.Vector3().crossVectors(fwd, axis).normalize();
      up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const N = 9;
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const target = pivot
            .clone()
            .addScaledVector(right, (i / (N - 1) - 0.5) * size * 0.8)
            .addScaledVector(up, (j / (N - 1) - 0.5) * size * 0.8);
          ray.set(from, target.sub(from).normalize());
          const hit = ray.intersectObjects(meshes, false)[0];
          // stickers go on the main body, not on small parts like a cap or latch
          if (!hit?.face || hit.object !== main) continue;
          const n = hit.face.normal
            .clone()
            .transformDirection(hit.object.matrixWorld);
          const facing = n.dot(ray.ray.direction.clone().negate());
          if (facing < 0.55) continue; // only spots that face us: stickers stay readable
          // ...and flat enough across the whole sticker, so it doesn't hang off an edge or bridge a ridge
          const flat = isFlat(hit, n);
          if (!flat) continue;
          found.push({
            s: {
              mesh: hit.object as THREE.Mesh,
              point: hit.point.clone(),
              normal: n,
              spin: 0,
            },
            back,
          });
        }
    }
  }
  // Spread them out: 3 on the front, 2 on the back, each as far from the others as possible
  const pick = (back: boolean, count: number, chosen: Spot[]) => {
    const pool = found.filter((f) => f.back === back).map((f) => f.s);
    if (!pool.length) return;
    // start nearest the middle of that side
    const mid = pool.reduce((a, b) =>
      a.point.distanceTo(pivot) < b.point.distanceTo(pivot) ? a : b,
    );
    const local: Spot[] = [mid];
    while (local.length < count) {
      let best: Spot | null = null;
      let bestD = -1;
      for (const p of pool) {
        const d = Math.min(
          ...local.map((q) => q.point.distanceTo(p.point)),
          ...chosen.map((q) => q.point.distanceTo(p.point)),
        );
        if (d > bestD) {
          bestD = d;
          best = p;
        }
      }
      if (!best || bestD < size * 0.2) break;
      local.push(best);
    }
    chosen.push(...local);
  };
  const spots: Spot[] = [];
  pick(false, 3, spots);
  pick(true, 2, spots);
  const spins = [0.12, -0.32, 0.38, -0.18, 0.26];
  spots.forEach((s, i) => (s.spin = spins[i % spins.length]));
  return spots;
}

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

    // Sticker spots, worked out at Blender's exact pose
    camera.updateMatrixWorld(true);
    const box = new THREE.Box3();
    meshes.forEach((m) => box.expandByObject(m));
    const big = box.getSize(new THREE.Vector3()).length();
    const spots = findSpots(meshes, camera, pivotAt, axis, big, 0.17 * big);
    const toPivot = pivot.matrixWorld.clone().invert();
    const geos = spots.map((s, i) => {
      const k = (i === 0 ? 0.22 : 0.17) * big;
      const m = new THREE.Matrix4().lookAt(
        s.point.clone().add(s.normal),
        s.point,
        axis,
      );
      const e = new THREE.Euler().setFromRotationMatrix(m);
      e.z += s.spin;
      const g = new DecalGeometry(
        s.mesh,
        s.point,
        e,
        new THREE.Vector3(k, k / sticker.aspect, k * 0.9),
      );
      g.applyMatrix4(toPivot);
      return g;
    });
    setDecals(geos);

    return () => {
      geos.forEach((g) => g.dispose());
      scene.remove(backGroup);
      meshes.forEach((m) => {
        pivot.remove(m);
        (m.material as THREE.Material).dispose();
      });
      scene.environment = prev.env;
      scene.environmentIntensity = prev.k;
      env.dispose();
    };
    // sticker.aspect changes the decal shape; the texture itself updates in place
  }, [gltf, object, scene, gl, camera, pivotAt, axis, sticker.aspect]);
  /* eslint-enable react-hooks/immutability */

  const start = React.useRef<number | null>(null);
  useFrame(({ clock }) => {
    const pivot = pivotRef.current;
    if (!pivot) return;
    start.current ??= clock.elapsedTime;
    const t = (clock.elapsedTime - start.current) % (TURN_S + REST_S);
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
            polygonOffsetFactor={-10}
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
