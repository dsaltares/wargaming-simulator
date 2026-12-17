import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";

// req: terrain.drape
const MAX_EDGE = 10;
const PATH_STEP = 5;
const CAP_SEGMENTS = 12;
const MAX_REFINE_PASSES = 24;

/** Triangles over plan points, three indices each, counter-clockwise seen from above. */
export type PlanMesh = { points: PlanePoint[]; triangles: number[] };

function twiceArea(a: PlanePoint, b: PlanePoint, c: PlanePoint): number {
  return (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
}

/** Each triangle turned counter-clockwise, so it faces up once lifted. */
function upward(points: readonly PlanePoint[], triangles: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i] ?? 0, triangles[i + 1] ?? 0, triangles[i + 2] ?? 0];
    const area = twiceArea(
      points[a] as PlanePoint,
      points[b] as PlanePoint,
      points[c] as PlanePoint,
    );
    out.push(...(area < 0 ? [a, c, b] : [a, b, c]));
  }
  return out;
}

// req: terrain.drape
/** A polygon's triangles, from `THREE.ShapeUtils`. */
export function polygonMesh(outline: readonly PlanePoint[]): PlanMesh {
  const contour = outline.map(({ x, y }) => new Vector2(x, y));
  const triangles = ShapeUtils.triangulateShape(contour, []).flat();
  return { points: [...outline], triangles: upward(outline, triangles) };
}

type Station = { point: PlanePoint; across: PlanePoint };

/** The total length up to each point of the line. */
function walked(line: readonly PlanePoint[]): number[] {
  const lengths = [0];
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1] as PlanePoint;
    const q = line[i] as PlanePoint;
    lengths.push((lengths[i - 1] ?? 0) + Math.hypot(q.x - p.x, q.y - p.y));
  }
  return lengths;
}

function pointAt(line: readonly PlanePoint[], lengths: readonly number[], at: number): PlanePoint {
  // Rounding can put the last station a hair past the end: it then lies on the last segment.
  const found = lengths.findIndex((length) => length >= at);
  const i = found === -1 ? line.length - 1 : Math.max(1, found);
  const p = line[i - 1] as PlanePoint;
  const q = line[i] as PlanePoint;
  const span = (lengths[i] ?? 0) - (lengths[i - 1] ?? 0);
  const t = span === 0 ? 0 : Math.min(1, (at - (lengths[i - 1] ?? 0)) / span);
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}

/** Points every `PATH_STEP` mm along the line and its end, each with its unit left direction. */
function stations(line: readonly PlanePoint[]): Station[] {
  const lengths = walked(line);
  const total = lengths[lengths.length - 1] ?? 0;
  const count = Math.max(1, Math.ceil(total / PATH_STEP));
  const points = Array.from({ length: count + 1 }, (_, i) =>
    pointAt(line, lengths, (total * i) / count),
  );
  return points.map((point, i) => {
    const before = points[Math.max(0, i - 1)] as PlanePoint;
    const after = points[Math.min(points.length - 1, i + 1)] as PlanePoint;
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    const across = { x: -(after.y - before.y) / length, y: (after.x - before.x) / length };
    return { point, across };
  });
}

function offset(point: PlanePoint, direction: PlanePoint, by: number): PlanePoint {
  return { x: point.x + direction.x * by, y: point.y + direction.y * by };
}

/** A half disc from `left` round to `right` about `centre`, bulging toward `outward`. */
function cap(mesh: PlanMesh, ends: [number, number, number], outward: PlanePoint, r: number) {
  const [left, centre, right] = ends;
  const middle = mesh.points[centre] as PlanePoint;
  const across = {
    x: (mesh.points[left]?.x ?? 0) - middle.x,
    y: (mesh.points[left]?.y ?? 0) - middle.y,
  };
  let previous = left;
  for (let k = 1; k <= CAP_SEGMENTS; k++) {
    const angle = (Math.PI * k) / CAP_SEGMENTS;
    let index = right;
    if (k < CAP_SEGMENTS) {
      index = mesh.points.length;
      mesh.points.push({
        x: middle.x + across.x * Math.cos(angle) + outward.x * r * Math.sin(angle),
        y: middle.y + across.y * Math.cos(angle) + outward.y * r * Math.sin(angle),
      });
    }
    mesh.triangles.push(centre, previous, index);
    previous = index;
  }
}

// req: terrain.drape
/** A ribbon `halfWidth` either side of the line, sampled every 5 mm, with round end caps. */
export function pathMesh(line: readonly PlanePoint[], halfWidth: number): PlanMesh {
  const along = stations(line);
  const mesh: PlanMesh = { points: [], triangles: [] };
  for (const { point, across } of along) {
    mesh.points.push(offset(point, across, halfWidth), point, offset(point, across, -halfWidth));
  }
  for (let i = 0; i + 1 < along.length; i++) {
    const [l, c, r] = [3 * i, 3 * i + 1, 3 * i + 2];
    mesh.triangles.push(l, c, c + 3, l, c + 3, l + 3, c, r, r + 3, c, r + 3, c + 3);
  }
  const first = along[0] as Station;
  const last = along[along.length - 1] as Station;
  const end = 3 * (along.length - 1);
  cap(mesh, [0, 1, 2], { x: -first.across.y, y: first.across.x }, halfWidth);
  cap(mesh, [end, end + 1, end + 2], { x: last.across.y, y: -last.across.x }, halfWidth);
  return { points: mesh.points, triangles: upward(mesh.points, mesh.triangles) };
}

/** Splits each edge longer than the limit at its middle, the same point for both its sides. */
function splitter(mesh: PlanMesh, limit: number) {
  const middles = new Map<string, number>();
  return (a: number, b: number): number => {
    const p = mesh.points[a] as PlanePoint;
    const q = mesh.points[b] as PlanePoint;
    if (Math.hypot(q.x - p.x, q.y - p.y) <= limit) {
      return -1;
    }
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const known = middles.get(key);
    if (known !== undefined) {
      return known;
    }
    const index = mesh.points.length;
    mesh.points.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    middles.set(key, index);
    return index;
  };
}

/** A triangle's parts once some of its edges (ab, bc, ca) are split at `m`; -1 is unsplit. */
function subdivide(v: [number, number, number], m: [number, number, number]): number[] {
  const splits = m.filter((index) => index >= 0).length;
  for (let turn = 0; turn < 3; turn++) {
    const at = (list: readonly number[], k: number) => list[(turn + k) % 3] ?? -1;
    const [a, b, c] = [at(v, 0), at(v, 1), at(v, 2)];
    const [ab, bc, ca] = [at(m, 0), at(m, 1), at(m, 2)];
    if (splits === 1 && ab >= 0) {
      return [a, ab, c, ab, b, c];
    }
    if (splits === 2 && ca < 0) {
      return [ab, b, bc, a, ab, bc, a, bc, c];
    }
    if (splits === 3) {
      return [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca];
    }
  }
  return v;
}

// req: terrain.drape
/** Splits every edge longer than 10 mm, keeping shared edges shared so the surface has no gaps. */
export function refine(mesh: PlanMesh, limit = MAX_EDGE): PlanMesh {
  let current: PlanMesh = { points: [...mesh.points], triangles: mesh.triangles };
  for (let pass = 0; pass < MAX_REFINE_PASSES; pass++) {
    const split = splitter(current, limit);
    const triangles: number[] = [];
    for (let i = 0; i < current.triangles.length; i += 3) {
      const v = current.triangles.slice(i, i + 3) as [number, number, number];
      const m: [number, number, number] = [split(v[0], v[1]), split(v[1], v[2]), split(v[2], v[0])];
      triangles.push(...subdivide(v, m));
    }
    const changed = triangles.length !== current.triangles.length;
    current = { points: current.points, triangles };
    if (!changed) {
      break;
    }
  }
  return current;
}

// req: terrain.drape
/** The plan mesh in Three's axes, each point at `height` there. */
export function drapedGeometry(mesh: PlanMesh, height: (point: PlanePoint) => number) {
  const positions = mesh.points.flatMap((point) => [point.x, height(point), -point.y]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(mesh.triangles);
  geometry.computeVertexNormals();
  return geometry;
}
