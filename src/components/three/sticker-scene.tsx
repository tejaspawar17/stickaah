"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Decal,
  Environment,
  Lightformer,
  OrbitControls,
  RoundedBox,
} from "@react-three/drei";
import { useEditor, type BombObject, type Finish } from "@/lib/editor-store";
import { applyMockup, drawSticker } from "@/lib/sticker-art";
import { TEXTURE_SETS, loadImage } from "@/lib/finish-textures";
import { crumpledRecipe, paperRecipe, stampRecipe } from "@/lib/finish-recipes";
import { embroideryRecipe, stitchesRecipe } from "@/lib/fabric-recipes";
import {
  BAKED_FINISHES,
  SURFACE_FINISHES,
  SURFACE_NORMAL_SCALE,
  bakedProps,
  finishBody,
  finishProps,
  useFinishMaps,
  useScanMaps,
} from "./finish-material";
import { surfaceRecipe, type SurfaceKind } from "@/lib/material-tiles";

/** Fabric-like finishes take their soft edge glow from the art's own colour. */
const ART_SHEEN: Finish[] = ["flock", "fleece", "satin", "mesh", "knit"];

/**
 * Draws the sticker into a canvas texture, applies the finish's mockup
 * layers (displace + blended photo texture) and redraws when inputs change.
 */
function useStickerTexture(borderMm: number, finish: Finish) {
  const artSrc = useEditor((s) => s.artSrc);
  const stamp = finish === "stamp";
  const [state] = React.useState(() => {
    const canvas = document.createElement("canvas");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { canvas, tex };
  });
  const [aspect, setAspect] = React.useState(1);
  const [surface, setSurface] = React.useState<THREE.Texture | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    // The canvas and texture are long-lived GPU resources, redrawn in place.
    /* eslint-disable react-hooks/immutability */
    const set = TEXTURE_SETS[finish];
    const draw = async () => {
      if (cancelled) return;
      const [art, overlay, displace] = await Promise.all([
        loadImage(artSrc),
        set?.overlay ? loadImage(set.overlay.src) : null,
        set?.displace ? loadImage(set.displace.src) : null,
      ]);
      if (cancelled) return;
      const layout = drawSticker(state.canvas, { borderMm, stamp, scale: 3, art });
      if (finish === "stamp") stampRecipe(state.canvas, layout);
      if (finish === "paper" || finish === "stamp") {
        const scan = await loadImage("/textures/paper_diff.jpg");
        if (cancelled) return;
        if (scan) paperRecipe(state.canvas, scan);
      } else if ((finish === "fabric" || finish === "stitch") && art) {
        const [satin, twill, outline, fill, outlineShade, fillShade, stitch, stitchShade] = await Promise.all([
          loadImage("/textures/fabric/satin_shade.jpg"),
          loadImage("/textures/fabric/twill_shade.jpg"),
          finish === "fabric" ? loadImage("/textures/fabric/merrow_height.png") : null,
          finish === "fabric" ? loadImage("/textures/fabric/yarn_height.png") : null,
          finish === "fabric" ? loadImage("/textures/fabric/merrow_shade.jpg") : null,
          finish === "fabric" ? loadImage("/textures/fabric/yarn_shade.jpg") : null,
          finish === "fabric" ? loadImage("/textures/fabric/fill_height.png") : null,
          finish === "fabric" ? loadImage("/textures/fabric/fill_shade.jpg") : null,
        ]);
        if (cancelled) return;
        if (finish === "stitch") stitchesRecipe(state.canvas, layout, art, { satin, twill });
        else embroideryRecipe(state.canvas, layout, art, { satin, twill, outline, fill, outlineShade, fillShade, stitch, stitchShade });
      }
      const displaceArgs = displace && set?.displace ? { ...set.displace, img: displace } : undefined;
      if (finish === "crumpled") {
        applyMockup(state.canvas, { displace: displaceArgs });
        const [creases, photo] = await Promise.all([
          loadImage("/textures/crumpled_disp.jpg"),
          loadImage("/textures/crumpled_diff.jpg"),
        ]);
        if (cancelled) return;
        if (creases) crumpledRecipe(state.canvas, creases, photo);
      } else applyMockup(state.canvas, {
        overlay: overlay && set?.overlay ? { ...set.overlay, img: overlay } : undefined,
        displace: displaceArgs,
      });
      // Holes, loops and threads cut into the art at its own size, with a
      // matching normal map so the light follows every thread
      if ((SURFACE_FINISHES as readonly string[]).includes(finish)) {
        const normal = new THREE.CanvasTexture(surfaceRecipe(state.canvas, finish as SurfaceKind));
        normal.anisotropy = 8;
        setSurface((old) => {
          old?.dispose();
          return normal;
        });
      } else setSurface(null);
      // A resized canvas needs a fresh GPU texture, not an in-place update
      const size = `${state.canvas.width}x${state.canvas.height}`;
      if (state.tex.userData.size !== size) {
        state.tex.dispose();
        state.tex.userData.size = size;
      }
      state.tex.needsUpdate = true;
      setAspect(state.canvas.width / state.canvas.height);
    };
    /* eslint-enable react-hooks/immutability */
    draw();
    document.fonts?.ready.then(draw);
    return () => {
      cancelled = true;
    };
  }, [borderMm, stamp, finish, state, artSrc]);
  return { texture: state.tex, aspect, surface };
}

/** Material settings for a finish, plus the art-aligned surface normal if it has one. */
function useFinishProps(finish: Finish, texture: THREE.Texture, surface: THREE.Texture | null) {
  const maps = useFinishMaps();
  const scans = useScanMaps(finish);
  return React.useMemo(() => {
    const p = finishProps(finish, maps, scans);
    if (surface) {
      const k = SURFACE_NORMAL_SCALE[finish] ?? 1;
      p.normalMap = surface;
      p.normalScale = new THREE.Vector2(k, k);
    }
    if (ART_SHEEN.includes(finish)) p.sheenColorMap = texture;
    return p;
  }, [finish, maps, scans, surface, texture]);
}

/**
 * A short pile of fibres for flock and fleece: thin copies of the face
 * stacked just above it, each keeping fewer strands than the one below, so
 * the tips thin out and the roots look denser and darker.
 */
function Fuzz({ w, h, texture, fuzz }: { w: number; h: number; texture: THREE.Texture; fuzz: NonNullable<ReturnType<typeof finishBody>["fuzz"]> }) {
  const maps = useFinishMaps();
  const strands = React.useMemo(() => {
    const t = maps.strands.clone();
    t.repeat.set(fuzz.repeat, fuzz.repeat / (w / h));
    t.needsUpdate = true;
    return t;
  }, [maps, fuzz.repeat, w, h]);
  return (
    <>
      {Array.from({ length: fuzz.shells }, (_, i) => {
        const k = (i + 1) / fuzz.shells;
        const tone = 0.72 + 0.4 * k;
        return (
          <mesh key={i} position-z={k * fuzz.length} renderOrder={i + 1}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial
              map={texture}
              alphaMap={strands}
              alphaTest={0.3 + 0.62 * k}
              color={new THREE.Color(tone, tone, tone)}
              roughness={1}
              depthWrite
            />
          </mesh>
        );
      })}
    </>
  );
}

/**
 * Studio lighting for print finishes. No point light: a point light makes a
 * hard white hotspot on gloss. Instead a soft key light gives the shading,
 * and wide soft strips in the environment give the long, sliding sheen you
 * see when you tilt a real vinyl sticker.
 */
function Lights() {
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[2, 3, 5]} intensity={1.4} />
      <Environment resolution={256}>
        {/* Long diagonal sheen strip in front: slides across as the sticker tilts */}
        <Lightformer form="rect" intensity={1.1} position={[-1.5, 1.5, 5]} rotation-z={-0.6} scale={[12, 0.5, 1]} />
        {/* Soft overhead box */}
        <Lightformer form="rect" intensity={0.8} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        {/* Coloured rims for foil and chrome to pick up */}
        <Lightformer form="rect" intensity={2.2} color="#ff5fa2" position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#2f5bff" position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#19b8a6" position={[0, -4, 3]} rotation-x={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
    </>
  );
}

/** A flat die-cut sticker with real edge thickness that tilts toward the pointer. */
function TiltingSticker({ finish, borderMm }: { finish: Finish; borderMm: number }) {
  const group = React.useRef<THREE.Group>(null);
  const { texture, aspect, surface } = useStickerTexture(borderMm, finish);
  const props = useFinishProps(finish, texture, surface);
  const body = finishBody(finish);
  const viewport = useThree((st) => st.viewport);
  const w = Math.min(2.6, viewport.width * 0.82, viewport.height * 0.82 * aspect);
  const h = w / aspect;

  // Frame-rate independent easing toward the pointer, plus a slow idle
  // float so the sticker never sits perfectly still.
  // A small spring "pop" when the sticker appears and whenever the finish changes
  const pop = React.useRef({ x: 0.82, v: 0 });
  React.useEffect(() => {
    pop.current.v -= 1.1;
  }, [finish]);

  useFrame(({ pointer, clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const sp = pop.current;
    const step = Math.min(dt, 1 / 30);
    sp.v += (-(sp.x - 1) * 260 - sp.v * 20) * step;
    sp.x += sp.v * step;
    g.scale.setScalar(sp.x);
    const t = clock.elapsedTime;
    const tx = -pointer.y * 0.35 + Math.sin(t * 0.6) * 0.03;
    const ty = pointer.x * 0.45 + Math.cos(t * 0.5) * 0.04;
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, tx, 4.5, dt);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, ty, 4.5, dt);
    g.position.y = THREE.MathUtils.damp(g.position.y, Math.sin(t * 0.8) * 0.03, 3, dt);
  });

  const layers = body.layers;
  return (
    <group ref={group}>
      {body.fuzz && <Fuzz w={w} h={h} texture={texture} fuzz={body.fuzz} />}
      {Array.from({ length: layers }, (_, i) => (
        <mesh key={i} position-z={-i * body.gap}>
          <planeGeometry args={[w, h]} />
          {i === 0 ? (
            <meshPhysicalMaterial
              key={finish}
              map={texture}
              alphaTest={0.5}
              side={THREE.FrontSide}
              {...props}
              {...(BAKED_FINISHES.includes(finish) ? bakedProps(texture) : {})}
            />
          ) : (
            <meshStandardMaterial
              alphaMap={texture}
              alphaTest={0.5}
              color={i === layers - 1 ? "#d9d4c7" : body.edge}
              roughness={0.9}
              side={THREE.DoubleSide}
            />
          )}
        </mesh>
      ))}
    </group>
  );
}

const DECALS: Record<BombObject, { p: [number, number, number]; s: number; spin: number }[]> = {
  "soda-can": [
    { p: [0, 0.25, 0.62], s: 0.95, spin: 0.1 },
    { p: [0.55, -0.45, 0.3], s: 0.7, spin: -0.3 },
    { p: [-0.5, -0.35, 0.36], s: 0.65, spin: 0.4 },
    { p: [-0.3, 0.7, -0.52], s: 0.7, spin: 0.2 },
  ],
  lemon: [
    { p: [0, 0.15, 0.8], s: 0.75, spin: -0.15 },
    { p: [0.55, -0.35, 0.5], s: 0.55, spin: 0.35 },
    { p: [-0.45, 0.55, 0.45], s: 0.5, spin: -0.4 },
  ],
  "traffic-cone": [
    { p: [0, 0.05, 0.42], s: 0.55, spin: 0.1 },
    { p: [0.3, -0.45, 0.45], s: 0.5, spin: -0.3 },
    { p: [-0.35, -0.3, 0.42], s: 0.45, spin: 0.4 },
  ],
  "floppy-disk": [
    { p: [0, -0.25, 0.04], s: 0.95, spin: -0.08 },
    { p: [0.45, 0.45, 0.04], s: 0.45, spin: 0.35 },
  ],
};

let lemonGeo: THREE.LatheGeometry | null = null;
/** A lemon silhouette: an ellipsoid body with a small point at each end. */
function lemonGeometry() {
  if (lemonGeo) return lemonGeo;
  const pts: THREE.Vector2[] = [];
  const N = 80;
  for (let i = 0; i <= N; i++) {
    const y = -1.15 + (2.3 * i) / N;
    const a = Math.abs(y);
    const body = 0.84 * Math.sqrt(Math.max(0, 1 - (a / 1.0) ** 2));
    const tip = a > 0.85 ? 0.16 * Math.max(0, 1 - (a - 0.95) / 0.2) : 0;
    pts.push(new THREE.Vector2(Math.max(body, tip, 0.0001), y));
  }
  pts[0].x = 0;
  pts[N].x = 0;
  lemonGeo = new THREE.LatheGeometry(pts, 96);
  lemonGeo.computeVertexNormals();
  return lemonGeo;
}

function decalRotation([x, y, z]: [number, number, number], spin: number) {
  const n = new THREE.Vector3(x, y * 0.4, z).normalize();
  const m = new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const e = new THREE.Euler().setFromRotationMatrix(m);
  e.z += spin;
  return e;
}

function StickerDecals({ object, texture, props }: { object: BombObject; texture: THREE.Texture; props: Partial<THREE.MeshPhysicalMaterialParameters> }) {
  return (
    <>
      {DECALS[object].map((d, i) => (
        <Decal key={`${object}-${i}`} position={d.p} rotation={decalRotation(d.p, d.spin)} scale={[d.s, d.s * 0.875, 1]}>
          <meshPhysicalMaterial
            map={texture}
            transparent
            alphaTest={0.5}
            polygonOffset
            polygonOffsetFactor={-10}
            depthTest
            {...props}
          />
        </Decal>
      ))}
    </>
  );
}

/** Shrinks the 3D object on narrow screens so it never overflows. */
function FitToView({ children }: { children: React.ReactNode }) {
  const viewport = useThree((st) => st.viewport);
  const k = Math.min(1, viewport.width / 2.6, viewport.height / 2.7);
  return <group scale={k}>{children}</group>;
}

function BombedObject({ object, finish, borderMm }: { object: BombObject; finish: Finish; borderMm: number }) {
  const maps = useFinishMaps();
  const { texture, surface } = useStickerTexture(borderMm, finish);
  const props = useFinishProps(finish, texture, surface);
  const decals = <StickerDecals object={object} texture={texture} props={props} />;

  switch (object) {
    case "soda-can":
      return (
        <group position-y={0.1}>
          <mesh castShadow>
            <cylinderGeometry args={[0.62, 0.62, 1.9, 96, 1]} />
            <meshPhysicalMaterial color="#c9cbd1" metalness={1} roughness={0.22} clearcoat={0.4} />
            {decals}
          </mesh>
          <mesh position-y={1.0}>
            <cylinderGeometry args={[0.5, 0.62, 0.1, 96]} />
            <meshPhysicalMaterial color="#b9bbc2" metalness={1} roughness={0.3} />
          </mesh>
          <mesh position-y={-1.0}>
            <cylinderGeometry args={[0.62, 0.52, 0.1, 96]} />
            <meshPhysicalMaterial color="#b9bbc2" metalness={1} roughness={0.3} />
          </mesh>
        </group>
      );
    case "lemon":
      return (
        <group rotation-z={0.35}>
          <mesh castShadow geometry={lemonGeometry()}>
            <meshPhysicalMaterial
              color="#f3c81c"
              roughness={0.5}
              clearcoat={0.25}
              normalMap={maps.grain}
              normalScale={new THREE.Vector2(0.15, 0.15)}
            />
            {decals}
          </mesh>
        </group>
      );
    case "traffic-cone":
      return (
        <group position-y={-0.1}>
          <mesh position-y={0.15} castShadow>
            <coneGeometry args={[0.72, 1.9, 96, 1, true]} />
            <meshPhysicalMaterial color="#ff5a1f" roughness={0.45} clearcoat={0.5} side={THREE.DoubleSide} />
            {decals}
          </mesh>
          <RoundedBox args={[1.8, 0.12, 1.8]} radius={0.05} position-y={-0.85}>
            <meshPhysicalMaterial color="#ff5a1f" roughness={0.5} />
          </RoundedBox>
        </group>
      );
    case "floppy-disk":
      return (
        <group rotation={[-0.25, 0.3, 0.08]}>
          <RoundedBox args={[1.9, 1.9, 0.07]} radius={0.03} castShadow>
            <meshPhysicalMaterial color="#ff2e55" roughness={0.35} clearcoat={0.6} transmission={0.25} thickness={0.1} />
            {decals}
          </RoundedBox>
          <mesh position={[0.1, 0.62, 0.04]}>
            <boxGeometry args={[1, 0.62, 0.02]} />
            <meshPhysicalMaterial color="#d9dadf" metalness={1} roughness={0.28} />
          </mesh>
        </group>
      );
  }
}

export default function StickerScene() {
  const { view, finish, borderMm, object } = useEditor();
  const bomb = view === "object";
  return (
    <Canvas
      key={bomb ? "bomb" : "tilt"}
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, bomb ? 4.6 : 4], fov: 35 }}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}
      shadows
    >
      <Lights />
      {bomb ? (
        <>
          <FitToView>
            <BombedObject object={object} finish={finish} borderMm={borderMm} />
          </FitToView>
          <OrbitControls enablePan={false} minDistance={3} maxDistance={7} autoRotate autoRotateSpeed={0.8} />
        </>
      ) : (
        <TiltingSticker finish={finish} borderMm={borderMm} />
      )}
      <ContactShadows position={[0, -1.35, 0]} opacity={0.5} scale={8} blur={2.6} far={3} frames={bomb ? Infinity : 1} />
    </Canvas>
  );
}
