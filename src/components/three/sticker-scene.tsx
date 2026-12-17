"use client";

import * as React from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Decal,
  Environment,
  Lightformer,
  OrbitControls,
  RoundedBox,
} from "@react-three/drei";
import { knitAcross, useEditor, type BombObject, type Finish } from "@/lib/editor-store";
import { HqRenderer } from "./hq-renderer";
import { applyMockup, drawSticker } from "@/lib/sticker-art";
import { PAPER_SCANS, TEXTURE_SETS, loadImage } from "@/lib/finish-textures";
import { comicRecipe, crumpledRecipe, glossyGrain, paperRecipe } from "@/lib/finish-recipes";
import { drawStamp } from "@/lib/stamp-recipe";
import { scanPaperOverlay } from "@/lib/paper-grain";
import { HOLO_FILMS, holoWhiteMask } from "@/lib/holo-print";
import { stitchesRecipe } from "@/lib/fabric-recipes";
import { embroideryMaker } from "@/lib/embroidery-run";
import { beginBuild, endBuild, markLong, reportProgress } from "@/lib/build-status";
import { CutLineLoader, stickerOutline } from "./cut-line-loader";
import {
  BAKED_FINISHES,
  SURFACE_FINISHES,
  HOLO_UNIFORMS,
  SURFACE_NORMAL_SCALE,
  bakedProps,
  finishBody,
  finishProps,
  texturedFilmProps,
  useFinishMaps,
  useScanMaps,
} from "./finish-material";
import { blackBorder, blenderGlossyProps, blenderHoloProps, isBlenderHolo } from "./blender-finishes";
import { inflateField, inflateGeometry, type InflateField } from "@/lib/inflate";
import { heightImageToNormal, imageData, surfaceRecipe, type BakedTile, type KnitCord, type SurfaceKind } from "@/lib/material-tiles";

/** Tiles baked in Blender for the art-aligned patterns (see public/textures/bakes). */
/** Knit is now drawn in code (see material-tiles.ts); its Blender bake is kept but unused. */
const BAKED_TILES: Partial<Record<SurfaceKind, { cells: number; holeBelow?: number }>> = {
  mesh: { cells: 4, holeBelow: 0.12 },
};
async function loadTile(kind: SurfaceKind): Promise<BakedTile | null> {
  if (kind === "knit") {
    // The knitted cord for the border, baked in Blender (scripts/cordbake.py)
    const [h, s] = await Promise.all([loadImage("/textures/bakes/cord_height.png"), loadImage("/textures/bakes/cord_shade.jpg")]);
    return h && s ? { height: imageData(h), shade: imageData(s), cells: 8 } : null;
  }
  const spec = BAKED_TILES[kind];
  if (!spec) return null;
  const [h, s] = await Promise.all([
    loadImage(`/textures/bakes/${kind}_height.png`),
    loadImage(`/textures/bakes/${kind}_shade.jpg`),
  ]);
  if (!h || !s) return null;
  return { height: imageData(h), shade: imageData(s), ...spec };
}

/** Real patches and foam stickers bulge a little; vinyl, foil and paper stay flat. */
const PUFF: Partial<Record<Finish, number>> = { fabric: 0.05, stitch: 0.04, foam: 0.07, flock: 0.03, fleece: 0.05, knit: 0.04, satin: 0.035 };

/**
 * Height of the puff at every point: 0 at the cut line, rising smoothly to 1
 * a little way in (like stuffing pressing out the fabric). Made by blurring
 * the sticker's own shape, so it follows any outline.
 */
function puffField(canvas: HTMLCanvasElement) {
  const S = 160;
  const k = S / Math.max(canvas.width, canvas.height);
  const w = Math.max(2, Math.round(canvas.width * k)), h = Math.max(2, Math.round(canvas.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.filter = `blur(${Math.round(S * 0.06)}px)`;
  x.drawImage(canvas, 0, 0, w, h);
  const a = x.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const t = Math.min(1, Math.max(0, (a[i * 4 + 3] / 255 - 0.5) / 0.5));
    out[i] = Math.sqrt(t * (2 - t)); // rounded shoulder
  }
  return { w, h, data: out };
}

function puffGeometry(w: number, h: number, field: ReturnType<typeof puffField>, amount: number) {
  const g = new THREE.PlaneGeometry(w, h, 160, Math.max(8, Math.round(160 * (h / w))));
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const fx = Math.min(field.w - 1, Math.round(uv.getX(i) * (field.w - 1)));
    const fy = Math.min(field.h - 1, Math.round((1 - uv.getY(i)) * (field.h - 1)));
    pos.setZ(i, field.data[fy * field.w + fx] * amount);
  }
  g.computeVertexNormals();
  return g;
}

/** Fabric-like finishes take their soft edge glow from the art's own colour. */
const ART_SHEEN: Finish[] = ["flock", "fleece", "satin", "mesh", "knit"];

/**
 * Draws the sticker into a canvas texture, applies the finish's mockup
 * layers (displace + blended photo texture) and redraws when inputs change.
 */
function useStickerTexture(borderMm: number, finish: Finish) {
  const artSrc = useEditor((s) => s.artSrc);
  const stamp = finish === "stamp";
  const stampStyle = useEditor((s) => s.stampStyle);
  const smoothing = useEditor((s) => s.smoothing);
  const holoWhite = useEditor((s) => s.holoWhite);
  const holoFilm = useEditor((s) => s.holoFilm);
  const blackEdge = useEditor((s) => s.glossyFilm === "pebbled-black");
  const filmGrain = useEditor((s) => s.glossyFilm === "textured");
  const inflate = useEditor((s) => s.inflate);
  const knitSize = useEditor((s) => s.knitSize);
  React.useEffect(() => {
    HOLO_UNIFORMS.uHoloFilm.value = HOLO_FILMS.indexOf(holoFilm);
  }, [holoFilm]);
  const [state] = React.useState(() => {
    const canvas = document.createElement("canvas");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { canvas, tex };
  });
  const [aspect, setAspect] = React.useState(1);
  const [surface, setSurface] = React.useState<THREE.Texture | null>(null);
  const [puff, setPuff] = React.useState<ReturnType<typeof puffField> | null>(null);
  const [inflated, setInflated] = React.useState<InflateField | null>(null);
  const [cord, setCord] = React.useState<KnitCord | null>(null);
  const [shade, setShade] = React.useState<THREE.Texture | null>(null);
  const [hair, setHair] = React.useState<THREE.Texture | null>(null);
  const [relief, setRelief] = React.useState<THREE.Texture | null>(null);
  const [outline, setOutline] = React.useState<Float32Array | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    let build = 0;
    // The canvas and texture are long-lived GPU resources, redrawn in place.
    /* eslint-disable react-hooks/immutability */
    const set = TEXTURE_SETS[finish];
    const draw = async () => {
      if (cancelled) return;
      // The loader: one build per redraw; a newer one takes over
      const id = (build = beginBuild(finish));
      try {
        await drawFinish(id);
      } finally {
        endBuild(id);
      }
    };
    const stitchHooks = (id: number) => ({ onStart: () => markLong(id), onProgress: (p: number) => reportProgress(id, p) });
    const drawFinish = async (id: number) => {
      const [art, overlay, displace] = await Promise.all([
        loadImage(artSrc),
        set?.overlay ? loadImage(set.overlay.src) : null,
        set?.displace ? loadImage(set.displace.src) : null,
      ]);
      if (cancelled) return;
      const layout = stamp
        ? drawStamp(state.canvas, { art, style: stampStyle, scale: 3 })
        : drawSticker(state.canvas, { borderMm, scale: finish === "fabric" || finish === "knit" ? 4 : 3, art, smoothing });
      // The real die-cut outline, for the loader's cut line
      if (art) setOutline(stickerOutline(state.canvas));
      let paperNormal: HTMLCanvasElement | null = null;
      if (finish === "comic") {
        const [fibre, wear] = await Promise.all([
          loadImage("/textures/comic/fibre.png"),
          loadImage("/textures/comic/wear.png"),
        ]);
        if (cancelled) return;
        if (fibre && wear) comicRecipe(state.canvas, layout, art, fibre, wear);
        // Kmixc old folded paper over vertical ribbed (laid) paper, matte: softer Screen highlights
        const scan = await loadImage(PAPER_SCANS.comic);
        if (cancelled) return;
        if (scan) paperNormal = scanPaperOverlay(state.canvas, scan, { shadows: 0.6, highlights: 0.35, ribs: { pitch: 7, strength: 2, vertical: true } });
      } else if (finish === "stamp" && stampStyle === "engraved") {
        // Kmixc soft crumpled paper (Riso keeps the CC0 scan below)
        const scan = await loadImage(PAPER_SCANS.stamp);
        if (cancelled) return;
        if (scan) paperNormal = scanPaperOverlay(state.canvas, scan, { zoom: 1.6, tone: "#ece8de" });
      } else if (finish === "paper" || finish === "stamp") {
        const scan = await loadImage("/textures/paper_diff.jpg");
        if (cancelled) return;
        if (scan) paperRecipe(state.canvas, scan);
      } else if (finish === "stitch" && art) {
        const [satin, twill] = await Promise.all([
          loadImage("/textures/fabric/satin_shade.jpg"),
          loadImage("/textures/fabric/twill_shade.jpg"),
        ]);
        if (cancelled) return;
        stitchesRecipe(state.canvas, layout, art, { satin, twill });
      }
      // Embroidery: the stitch maker turns the flat sticker into thread
      // colours plus a stitch normal map and shade map (no painted shading)
      let threadMaps: Awaited<ReturnType<typeof embroideryMaker>> | null = null;
      if (finish === "fabric" && art) {
        threadMaps = await embroideryMaker(state.canvas, undefined, `fabric|${artSrc}|${borderMm}|${smoothing}`, stitchHooks(id));
        if (cancelled) return;
      } else if (finish === "knit" && art) {
        // Knitted wool: Embroidery's border stitches + a repeating knit height tile
        threadMaps = await embroideryMaker(state.canvas, true, `knit|${artSrc}|${borderMm}|${smoothing}`, stitchHooks(id));
        if (cancelled) return;
      }
      const displaceArgs = displace && set?.displace ? { ...set.displace, img: displace } : undefined;
      if (finish === "crumpled") {
        applyMockup(state.canvas, { displace: displaceArgs });
        const shade = await loadImage("/textures/paper/vinyl_shade.jpg");
        if (cancelled) return;
        if (shade) crumpledRecipe(state.canvas, shade);
      } else applyMockup(state.canvas, {
        overlay: overlay && set?.overlay ? { ...set.overlay, img: overlay } : undefined,
        displace: displaceArgs,
      });
      // Holes, loops and threads cut into the art at its own size, with a
      // matching normal map so the light follows every thread
      if (threadMaps) {
        const normal = new THREE.CanvasTexture(threadMaps.normal);
        normal.anisotropy = 8;
        const ao = new THREE.CanvasTexture(threadMaps.ao);
        setSurface((old) => {
          old?.dispose();
          return normal;
        });
        setShade((old) => {
          old?.dispose();
          return ao;
        });
        const hairTex = threadMaps.fuzz ? new THREE.CanvasTexture(threadMaps.fuzz) : null;
        setHair((old) => {
          old?.dispose();
          return hairTex;
        });
        const reliefTex = threadMaps.height ? new THREE.CanvasTexture(threadMaps.height) : null;
        setRelief((old) => {
          old?.dispose();
          return reliefTex;
        });
        setCord(null);
      } else if ((SURFACE_FINISHES as readonly string[]).includes(finish)) {
        const tile = await loadTile(finish as SurfaceKind);
        if (cancelled) return;
        const recipeOut: HTMLCanvasElement & { knitCord?: KnitCord } = surfaceRecipe(state.canvas, finish as SurfaceKind, tile, "border" in layout && layout.border ? layout.border * layout.scale : 0, knitAcross(knitSize));
        const normal = new THREE.CanvasTexture(recipeOut);
        setCord(recipeOut.knitCord ?? null);
        normal.anisotropy = 8;
        setSurface((old) => {
          old?.dispose();
          return normal;
        });
        setShade(null);
        setHair(null);
        setRelief(null);
      } else if (paperNormal) {
        // Paper grain catches the cursor light
        const normal = new THREE.CanvasTexture(paperNormal);
        normal.anisotropy = 8;
        setSurface((old) => {
          old?.dispose();
          return normal;
        });
        setShade(null);
        setHair(null);
        setRelief(null);
        setCord(null);
      } else {
        setSurface(null);
        setShade(null);
        setHair(null);
        setRelief(null);
        setCord(null);
      }
      if (finish === "glossy" && filmGrain) glossyGrain(state.canvas);
      if (finish === "glossy" && blackEdge) blackBorder(state.canvas, holoWhiteMask(state.canvas, layout, art, "border"));
      // Holo: which parts get white ink under the print (no film there)
      if (finish === "holo") {
        const mask = new THREE.CanvasTexture(holoWhiteMask(state.canvas, layout, art, holoWhite));
        HOLO_UNIFORMS.uWhiteMask.value?.dispose();
        HOLO_UNIFORMS.uWhiteMask.value = mask;
        HOLO_UNIFORMS.uHasWhite.value = holoWhite === "none" ? 0 : 1;
      }
      setPuff(PUFF[finish] ? puffField(state.canvas) : null);
      setInflated(inflate ? inflateField(state.canvas) : null);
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
      endBuild(build);
    };
  }, [borderMm, smoothing, stamp, stampStyle, holoWhite, blackEdge, filmGrain, finish, state, artSrc, inflate, knitSize]);
  return { texture: state.tex, aspect, surface, shade, hair, relief, puff, inflated, cord, outline };
}

/** A new film needs a freshly compiled material, so it goes in the material's key. */
function useFilmVariant(finish: Finish) {
  const holoFilm = useEditor((s) => s.holoFilm);
  const glossyFilm = useEditor((s) => s.glossyFilm);
  return finish === "holo" ? (isBlenderHolo(holoFilm) ? holoFilm : "film") : finish === "glossy" ? glossyFilm : "";
}

/** True for the four looks rebuilt from Tejas's Blender files. */
function useBlenderLook(finish: Finish) {
  const v = useFilmVariant(finish);
  return v === "chips" || v === "highlights" || v === "pebbled" || v === "pebbled-black";
}

/** Material settings for a finish, plus the art-aligned surface normal if it has one. */
function useFinishProps(finish: Finish, texture: THREE.Texture, aspect: number, surface: THREE.Texture | null, shade: THREE.Texture | null = null) {
  const holoFilm = useEditor((s) => s.holoFilm);
  const glossyFilm = useEditor((s) => s.glossyFilm);
  const maps = useFinishMaps();
  const scans = useScanMaps(finish);
  return React.useMemo(() => {
    // Tejas's Blender holos replace the holo film entirely; his glossies sit on top of Glossy
    const p = finish === "holo" && isBlenderHolo(holoFilm) ? blenderHoloProps(holoFilm, HOLO_UNIFORMS) : finishProps(finish, maps, scans);
    if (finish === "glossy") Object.assign(p, glossyFilm === "textured" ? texturedFilmProps(maps) : blenderGlossyProps(glossyFilm, aspect));
    if (surface) {
      const k = SURFACE_NORMAL_SCALE[finish] ?? 1;
      p.normalMap = surface;
      p.normalScale = new THREE.Vector2(k, k);
    }
    if (shade) {
      p.aoMap = shade;
      p.aoMapIntensity = 1;
    }
    if (ART_SHEEN.includes(finish)) p.sheenColorMap = texture;
    return p;
  }, [finish, maps, scans, surface, shade, texture, aspect, holoFilm, glossyFilm]);
}

/**
 * A short pile of fibres for flock and fleece: thin copies of the face
 * stacked just above it, each keeping fewer strands than the one below, so
 * the tips thin out and the roots look denser and darker.
 */
/** Knit relief: how far the knit height map really raises the surface (world units, sticker ~2 wide). */
const KNIT_RELIEF = 0.05;

function Fuzz({ w, h, texture, fuzz, geometry, hair, relief }: { w: number; h: number; texture: THREE.Texture; fuzz: NonNullable<ReturnType<typeof finishBody>["fuzz"]>; geometry?: THREE.BufferGeometry | null; hair?: THREE.Texture | null; relief?: Partial<THREE.MeshStandardMaterialParameters> }) {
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
          <mesh key={i} position-z={k * fuzz.length} renderOrder={i + 1} geometry={geometry ?? undefined}>
            {!geometry && <planeGeometry args={[w, h]} />}
            <meshStandardMaterial
              map={texture}
              {...relief}
              alphaMap={hair ?? strands}
              alphaTest={hair ? 0.05 + 0.9 * k : 0.3 + 0.62 * k}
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
 * The knit border as real geometry (Tejas, 11 Dec): a soft cream tube laid
 * along the outline, raised above the knit so it catches light and casts a
 * shadow. Its surface is the knitted cord baked in Blender
 * (scripts/cordbake.py): colour from the shade bake, bumps from the height.
 */
function useCordMaps() {
  const [maps, setMaps] = React.useState<{ map: THREE.Texture; normal: THREE.Texture } | null>(null);
  React.useEffect(() => {
    let off = false;
    Promise.all([loadImage("/textures/bakes/cord_albedo.jpg"), loadImage("/textures/bakes/cord_height.png")]).then(([s, h]) => {
      if (off || !s || !h) return;
      const map = new THREE.Texture(s);
      map.colorSpace = THREE.SRGBColorSpace;
      const normal = new THREE.CanvasTexture(heightImageToNormal(h, 6));
      for (const t of [map, normal]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.needsUpdate = true;
      }
      setMaps({ map, normal });
    });
    return () => {
      off = true;
    };
  }, []);
  return maps;
}

function RaisedCord({ cord, w, h }: { cord: KnitCord; w: number; h: number }) {
  const maps = useCordMaps();
  const k = w / cord.w; // canvas px -> world units
  const radius = cord.band * 0.6 * k; // a little fuller than the border, like a stuffed cord
  const geo = React.useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < cord.path.length; i += 2) {
      pts.push(new THREE.Vector3((cord.path[i] - cord.w / 2) * k, (cord.h / 2 - cord.path[i + 1]) * k, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
    const segs = Math.max(200, Math.round(curve.getLength() / (radius * 0.25)));
    const g = new THREE.TubeGeometry(curve, segs, radius, 20, true);
    // Squash it into a plump rope that sits on the sticker, not a full pipe
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.max(-radius * 0.2, pos.getZ(i)) * 0.8 + radius * 0.35);
    g.computeVertexNormals();
    g.userData.length = curve.getLength();
    return g;
  }, [cord, k, radius]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  const props = React.useMemo(() => {
    if (!maps) return null;
    // 8 stitches per tile; a stitch is half the cord's width long. Around the
    // tube, the tile's width covers the top half of the circle
    const stitches = geo.userData.length / (radius * 1.5);
    const map = maps.map.clone(), normal = maps.normal.clone();
    for (const t of [map, normal]) {
      t.repeat.set(Math.round(stitches / 8), 2);
      t.offset.set(0, 0); // the tile's middle sits on the top of the tube
      t.needsUpdate = true;
    }
    return { map, normal };
  }, [maps, geo, radius]);
  if (!props) return null;
  return (
    <mesh geometry={geo} castShadow>
      <meshPhysicalMaterial
        map={props.map}
        normalMap={props.normal}
        normalScale={new THREE.Vector2(1.2, 1.2)}
        color="#fffaf0"
        roughness={0.95}
        sheen={1}
        sheenRoughness={0.6}
        sheenColor={new THREE.Color("#ffffff")}
      />
    </mesh>
  );
}

/**
 * Studio lighting for print finishes. No point light: a point light makes a
 * hard white hotspot on gloss. Instead a soft key light gives the shading,
 * and wide soft strips in the environment give the long, sliding sheen you
 * see when you tilt a real vinyl sticker.
 */
/** Which light setup flatters each finish (his tool tunes light per look; so do we). */
type LightMood = "studio" | "foil" | "soft";
const LIGHT_MOOD: Partial<Record<Finish, LightMood>> = {
  holo: "foil", foil: "foil", chrome: "foil", glitter: "foil", glossy: "foil", perforated: "foil",
  fabric: "soft", stitch: "soft", flock: "soft", fleece: "soft", knit: "soft", satin: "soft", mesh: "soft", foam: "soft",
};

/**
 * Embroidery light, matched to Tejas's Substance Stager render (12 Dec,
 * measured over ~200 light setups): one key light from the top right, a
 * soft room around it at low strength.
 */
function ThreadLights() {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  React.useEffect(() => {
    // The scene is a long-lived three.js object; its environment is set in place
    /* eslint-disable react-hooks/immutability */
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const prev = { env: scene.environment, k: scene.environmentIntensity };
    scene.environment = env;
    scene.environmentIntensity = 0.3;
    return () => {
      scene.environment = prev.env;
      scene.environmentIntensity = prev.k;
      env.dispose();
      pm.dispose();
    };
    /* eslint-enable react-hooks/immutability */
  }, [gl, scene]);
  return <directionalLight position={[1.35, 3.6, 3.2]} intensity={4.5} />;
}

/**
 * Light for the Blender looks: an even, neutral studio like the HDRI in his
 * files, plus one large soft box near the camera for the gliding highlight.
 * The metallic print needs something bright to reflect or it goes dark.
 */
function SoftboxLights({ bright }: { bright: boolean }) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 3, 5]} intensity={0.9} />
      <Environment resolution={256}>
        <color attach="background" args={[bright ? "#c9c9c6" : "#8a8d91"]} />
        <Lightformer form="rect" intensity={1.5} position={[1.8, 1.6, 5]} scale={[2.4, 2.4, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
      </Environment>
    </>
  );
}

/** Glossy "Textured film": dark studio, strip lights and soft windows for the glints. */
function FilmLights() {
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 3, 5]} intensity={1.9} />
      <Environment resolution={512}>
        <color attach="background" args={["#0b0b0c"]} />
        {/* two thin strip lights in front, the classic product-shot reflection */}
        <Lightformer form="rect" intensity={6} position={[-1.2, 1.2, 5]} rotation-z={-0.5} scale={[10, 0.18, 1]} />
        <Lightformer form="rect" intensity={3} position={[1.6, -0.6, 5]} rotation-z={-0.5} scale={[10, 0.08, 1]} />
        {/* more strips around the front so a tilted sticker always catches one */}
        <Lightformer form="rect" intensity={4} position={[3.5, 3, 3.5]} rotation-z={0.6} rotation-y={-0.6} scale={[10, 0.25, 1]} />
        <Lightformer form="rect" intensity={3} position={[-3.5, -2.5, 3.5]} rotation-z={0.6} rotation-y={0.6} scale={[10, 0.2, 1]} />
        <Lightformer form="rect" intensity={3.5} position={[0, 4, 3]} rotation-x={0.9} scale={[10, 0.2, 1]} />
        {/* a broad soft window up-left: the hammered film breaks it into mottled glints */}
        <Lightformer form="rect" intensity={40} position={[-1.1, 0.9, 6]} rotation-y={0.18} rotation-x={-0.15} scale={[1.6, 1.2, 1]} />
        {/* a second window low-right: patches, not an even haze, so colours stay vivid */}
        <Lightformer form="rect" intensity={28} position={[1.4, -1, 6]} rotation-y={-0.22} rotation-x={0.17} scale={[1.4, 1, 1]} />
        {/* soft overhead box for the print, dim so it never washes the colour */}
        <Lightformer form="rect" intensity={0.7} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        {/* neutral side cards: a clean white edge glint at steep tilts */}
        <Lightformer form="rect" intensity={1.4} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[0.6, 6, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[0.6, 6, 1]} />
      </Environment>
    </>
  );
}

function Lights({ finish }: { finish: Finish }) {
  const blender = useBlenderLook(finish);
  const film = useEditor((s) => s.glossyFilm);
  if (finish === "fabric" || finish === "knit") return <ThreadLights />;
  if (finish === "glossy" && film === "textured") return <FilmLights />;
  if (blender) return <SoftboxLights key={finish} bright={finish === "glossy"} />;
  const mood = LIGHT_MOOD[finish] ?? "studio";
  const soft = mood === "soft";
  const foil = mood === "foil";
  return (
    <>
      <ambientLight intensity={soft ? 0.3 : 0.45} />
      {/* Fabric gets a low, raking key light so threads, pile and pores cast tiny shadows */}
      <directionalLight position={soft ? [-4, 2.2, 2.2] : [2, 3, 5]} intensity={soft ? 2.1 : 1.4} color={soft ? "#fff4e8" : "#ffffff"} />
      {soft && <directionalLight position={[3, -1, 3]} intensity={0.35} color="#dfe8ff" />}
      <Environment resolution={256}>
        {/* Long diagonal sheen strip in front: slides across as the sticker tilts */}
        <Lightformer form="rect" intensity={soft ? 0.5 : 1.1} position={[-1.5, 1.5, 5]} rotation-z={-0.6} scale={[12, 0.5, 1]} />
        {/* Soft overhead box */}
        <Lightformer form="rect" intensity={soft ? 1 : 0.8} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        {/* Coloured rims only where a metal or foil can show them off; elsewhere neutral so whites stay white */}
        <Lightformer form="rect" intensity={foil ? 2.2 : 0.6} color={foil ? "#ff5fa2" : "#ffffff"} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={foil ? 2.2 : 0.6} color={foil ? "#2f5bff" : "#ffffff"} position={[5, 0, 2]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} />
        <Lightformer form="rect" intensity={foil ? 1.2 : 0.4} color={foil ? "#19b8a6" : "#ffffff"} position={[0, -4, 3]} rotation-x={-Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
    </>
  );
}

/** A flat die-cut sticker with real edge thickness that tilts toward the pointer. */
function TiltingSticker({ finish, borderMm }: { finish: Finish; borderMm: number }) {
  const group = React.useRef<THREE.Group>(null);
  const { texture, aspect, surface, shade, hair, relief, puff, inflated, cord, outline } = useStickerTexture(borderMm, finish);
  const inflate = useEditor((s) => s.inflate);
  const puffiness = useEditor((s) => s.puffiness) / 100;
  const seamWrinkles = useEditor((s) => s.seamWrinkles) / 100;
  const props = useFinishProps(finish, texture, aspect, surface, shade);
  const variant = useFilmVariant(finish);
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
  const amount = PUFF[finish] ?? 0;
  const cushion = React.useMemo(
    () => (inflate && inflated ? { front: inflateGeometry(w, h, inflated, puffiness, seamWrinkles), back: inflateGeometry(w, h, inflated, puffiness, seamWrinkles, true) } : null),
    [inflate, inflated, puffiness, seamWrinkles, w, h],
  );
  React.useEffect(() => () => {
    cushion?.front.dispose();
    cushion?.back.dispose();
  }, [cushion]);
  const domedPuff = React.useMemo(() => (!cushion && puff && amount ? puffGeometry(w, h, puff, amount) : null), [cushion, puff, amount, w, h]);
  React.useEffect(() => () => domedPuff?.dispose(), [domedPuff]);
  // Knit: a finely divided sheet so the knit height can really raise the surface
  const reliefSheet = React.useMemo(() => (relief && !cushion && !domedPuff ? new THREE.PlaneGeometry(w, h, 640, Math.max(8, Math.round((640 * h) / w))) : null), [relief, cushion, domedPuff, w, h]);
  React.useEffect(() => () => reliefSheet?.dispose(), [reliefSheet]);
  const domed = cushion?.front ?? domedPuff ?? reliefSheet;
  const reliefProps = relief ? { displacementMap: relief, displacementScale: KNIT_RELIEF, displacementBias: -KNIT_RELIEF * 0.45 } : {};
  return (
    <group ref={group}>
      <CutLineLoader outline={outline} w={w} h={h} texture={texture} />
      {cord && <RaisedCord cord={cord} w={w} h={h} />}
      {body.fuzz && (finish !== "knit" || hair) && <Fuzz w={w} h={h} texture={texture} fuzz={body.fuzz} geometry={domed} hair={finish === "knit" ? hair : null} relief={reliefProps} />}
      {cushion && (
        <mesh geometry={cushion.back}>
          <meshStandardMaterial alphaMap={texture} alphaTest={0.5} color={body.edge} roughness={0.95} side={THREE.BackSide} />
        </mesh>
      )}
      {Array.from({ length: cushion ? 1 : layers }, (_, i) => (
        <mesh key={i} position-z={-i * body.gap} geometry={i === 0 && domed ? domed : undefined}>
          {!(i === 0 && domed) && <planeGeometry args={[w, h]} />}
          {i === 0 ? (
            <meshPhysicalMaterial
              key={`${finish}-${variant}-${surface ? "n" : ""}${shade ? "a" : ""}${relief ? "d" : ""}`}
              map={texture}
              alphaTest={0.5}
              side={THREE.FrontSide}
              {...props}
              {...reliefProps}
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

function StickerDecals({ object, texture, props, variant }: { object: BombObject; texture: THREE.Texture; props: Partial<THREE.MeshPhysicalMaterialParameters>; variant: string }) {
  return (
    <>
      {DECALS[object].map((d, i) => (
        <Decal key={`${object}-${i}`} position={d.p} rotation={decalRotation(d.p, d.spin)} scale={[d.s, d.s * 0.875, 1]}>
          <meshPhysicalMaterial
            key={variant}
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
  const { texture, aspect, surface, shade } = useStickerTexture(borderMm, finish);
  const props = useFinishProps(finish, texture, aspect, surface, shade);
  const variant = useFilmVariant(finish);
  const decals = <StickerDecals object={object} texture={texture} props={props} variant={variant} />;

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
      <Lights finish={finish} />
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
      <HqRenderer />
      <ContactShadows name="contact-shadows" position={[0, -1.35, 0]} opacity={0.5} scale={8} blur={2.6} far={3} frames={bomb ? Infinity : 1} />
    </Canvas>
  );
}
