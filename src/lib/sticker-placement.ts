import * as THREE from "three";
import { DecalGeometry } from "three/examples/jsm/geometries/DecalGeometry.js";

/**
 * Sticker-bombing a 3D model: find spots all round it and lay each sticker
 * on like a real one.
 *
 * Every spot is tested before a sticker goes there:
 *  - it must be on the model's main body and face outwards,
 *  - the whole sticker must land on the surface (not hang off an edge or
 *    into a hole), so no sticker gets cut,
 *  - the surface under it may curve, but not so much that the print would
 *    stretch, so no sticker's edge breaks,
 *  - it must not overlap a sticker already placed.
 * Bigger stickers are placed first, then smaller ones fill the gaps. If a
 * sticker fits nowhere, it is tried a little smaller before it is dropped.
 */

export type PlaceOptions = {
  /** how many stickers to aim for (4..12) */
  count: number;
  /** 0 = all one size, 1 = a wide mix of small and big */
  sizeMix: number;
  /** sticker width / height */
  aspect: number;
  /** a fixed seed, so the same settings always give the same layout */
  seed?: number;
  /** stickers already on the model: new ones keep clear of them */
  existing?: Spot[];
  /** lay every new sticker at this size instead of picking sizes */
  fixedSize?: number;
};

/**
 * Where one sticker sits: a point on the surface, the way the surface faces
 * there, the sticker's width (its height follows the art's aspect) and its
 * turn on the surface. All in the model's resting pose.
 */
export type Spot = { point: THREE.Vector3; normal: THREE.Vector3; size: number; spin: number };

/** The model's main body: the mesh with the most vertices. Stickers only go on it. */
export function mainMesh(meshes: THREE.Mesh[]) {
  return meshes.reduce((p, q) =>
    (p.geometry.attributes.position?.count ?? 0) >= (q.geometry.attributes.position?.count ?? 0) ? p : q,
  );
}

/** Half the diagonal of a sticker: how close two stickers may come. */
export const spotRadius = (s: Spot, aspect: number) => Math.hypot(s.size, s.size / aspect) / 2;

/** True when the spot keeps clear of every other sticker. */
export function clearOf(s: Spot, others: Spot[], aspect: number) {
  const r = spotRadius(s, aspect);
  return others.every((q) => s.point.distanceTo(q.point) > (r + spotRadius(q, aspect)) * 0.92);
}

/**
 * Lays one sticker on the surface and says whether it passes the same
 * tests as the automatic layout: the whole sticker landed (not cut, not
 * doubled over an edge) and it barely stretched.
 */
export function layDecal(main: THREE.Mesh, s: Spot, aspect: number, axis: THREE.Vector3) {
  const w = s.size;
  const h = s.size / aspect;
  const look = new THREE.Matrix4().lookAt(s.point.clone().add(s.normal), s.point, axis);
  const e = new THREE.Euler().setFromRotationMatrix(look);
  e.z += s.spin;
  const geometry = new DecalGeometry(main, s.point, e, new THREE.Vector3(w, h, Math.max(w, h) * 0.9));
  const m = measure(geometry, w, h);
  const ok = m.covered > 0.985 && m.covered < 1.03 && m.stretch < 1.1 && (m.worst ?? 1) < 1.5;
  return { geometry, ok };
}

/** A small, fast, repeatable random number generator. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Candidate = {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  view: THREE.Vector3;
  front: number;
};

const ray = new THREE.Raycaster();

/** Spots seen from six directions around the model's own axis, so stickers cover all of it for the spin. */
function candidates(
  main: THREE.Mesh,
  all: THREE.Mesh[],
  eye: THREE.Vector3,
  pivot: THREE.Vector3,
  axis: THREE.Vector3,
  span: number,
) {
  const out: Candidate[] = [];
  const toEye = eye.clone().sub(pivot);
  const camDir = toEye.clone().normalize();
  const VIEWS = 6;
  const N = 13;
  for (let v = 0; v < VIEWS; v++) {
    const from = pivot
      .clone()
      .add(toEye.clone().applyAxisAngle(axis, (v / VIEWS) * Math.PI * 2));
    const fwd = pivot.clone().sub(from).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, axis).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const target = pivot
          .clone()
          .addScaledVector(right, (i / (N - 1) - 0.5) * span)
          .addScaledVector(up, (j / (N - 1) - 0.5) * span);
        ray.set(from, target.sub(from).normalize());
        const hit = ray.intersectObjects(all, false)[0];
        if (!hit?.face || hit.object !== main) continue;
        const normal = hit.face.normal
          .clone()
          .transformDirection(hit.object.matrixWorld);
        if (normal.dot(fwd) > -0.5) continue; // faces this view well enough to read
        out.push({
          point: hit.point.clone(),
          normal,
          view: fwd.clone(),
          front: normal.dot(camDir),
        });
      }
  }
  return out;
}

/** Cheap first test: probes around the spot all land on the same body, close to its plane. */
function roughlyFlat(
  c: Candidate,
  main: THREE.Mesh,
  all: THREE.Mesh[],
  k: number,
) {
  const right = new THREE.Vector3()
    .crossVectors(
      c.normal,
      Math.abs(c.normal.y) < 0.9
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0),
    )
    .normalize();
  const up = new THREE.Vector3().crossVectors(right, c.normal).normalize();
  for (let d = 0; d < 8; d++) {
    const a = (d / 8) * Math.PI * 2;
    const p = c.point
      .clone()
      .addScaledVector(right, Math.cos(a) * k * 0.45)
      .addScaledVector(up, Math.sin(a) * k * 0.45);
    ray.set(p.clone().addScaledVector(c.normal, k), c.normal.clone().negate());
    const h = ray.intersectObjects(all, false)[0];
    if (!h?.face || h.object !== main) return false;
    if (Math.abs(h.point.clone().sub(c.point).dot(c.normal)) > k * 0.35)
      return false;
  }
  return true;
}

/**
 * The real test: lay the sticker and measure it.
 * covered = how much of the sticker's square landed on the surface (1 = all of it)
 * stretch = surface area under it / its flat area (1 = no stretch)
 */
function measure(g: THREE.BufferGeometry, w: number, h: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  if (!pos || pos.count < 3) return { covered: 0, stretch: 99 };
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  let uvArea = 0;
  let area = 0;
  let worst = 1;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const tri = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
    const u =
      Math.abs(
        (uv.getX(i + 1) - uv.getX(i)) * (uv.getY(i + 2) - uv.getY(i)) -
          (uv.getX(i + 2) - uv.getX(i)) * (uv.getY(i + 1) - uv.getY(i)),
      ) / 2;
    uvArea += u;
    area += tri;
    const flat = u * w * h;
    if (flat > 1e-9 && u > 0.002) worst = Math.max(worst, tri / flat);
  }
  return {
    covered: uvArea,
    stretch: area / Math.max(1e-9, uvArea * w * h),
    worst,
  };
}

export function placeStickers(
  meshes: THREE.Mesh[],
  camera: THREE.Camera,
  pivot: THREE.Vector3,
  axis: THREE.Vector3,
  opts: PlaceOptions,
) {
  const main = mainMesh(meshes);
  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  const big = box.getSize(new THREE.Vector3()).length();
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const pool = candidates(main, meshes, eye, pivot, axis, big * 0.85);

  const rand = rng(opts.seed ?? 7);
  const count = Math.round(THREE.MathUtils.clamp(opts.count, 1, 24));
  // More stickers: a bit smaller each, so they still fit
  const base = big * 0.17 * Math.sqrt(6 / Math.max(6, count));
  const sizes = Array.from({ length: count }, () => {
    if (opts.fixedSize) return opts.fixedSize;
    const t = rand() - 0.5;
    return THREE.MathUtils.clamp(
      base * Math.pow(2, t * 2.4 * opts.sizeMix),
      big * 0.08,
      big * 0.3,
    );
  }).sort((p, q) => q - p);
  const spins = Array.from({ length: count }, () => (rand() - 0.5) * 1.1);

  type Placed = { point: THREE.Vector3; r: number };
  const placed: Placed[] = (opts.existing ?? []).map((q) => ({ point: q.point, r: spotRadius(q, opts.aspect) }));
  const out: { geometry: THREE.BufferGeometry; size: number; spot: Spot }[] = [];
  const order = (p: Candidate) => {
    // spread out (far from what's placed), with a nudge toward what the camera sees first
    let d = Infinity;
    for (const q of placed) d = Math.min(d, p.point.distanceTo(q.point) - q.r);
    return (
      (placed.length ? d : 0) +
      p.front * big * (placed.length < 3 ? 0.25 : 0.05)
    );
  };

  for (let s = 0; s < sizes.length; s++) {
    let k = sizes[s];
    let done = false;
    for (
      let attempt = 0;
      attempt < 3 && !done && k > big * 0.06;
      attempt++, k *= 0.82
    ) {
      const w = k;
      const h = k / opts.aspect;
      const r = Math.hypot(w, h) / 2;
      const free = pool.filter((p) =>
        placed.every((q) => p.point.distanceTo(q.point) > (r + q.r) * 0.92),
      );
      free.sort((p, q) => order(q) - order(p));
      let tries = 0;
      for (const c of free) {
        if (tries > 14) break;
        if (!roughlyFlat(c, main, meshes, Math.max(w, h))) continue;
        tries++;
        const spot: Spot = { point: c.point.clone(), normal: c.normal.clone(), size: k, spin: spins[s] };
        const { geometry: g, ok } = layDecal(main, spot, opts.aspect, axis);
        if (ok) {
          out.push({ geometry: g, size: k, spot });
          placed.push({ point: c.point, r });
          done = true;
          break;
        }
        g.dispose();
      }
    }
  }
  return out;
}
