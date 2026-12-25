import { closedRing, itemAt, lastOf } from "#/lists.ts";
import type { PlanePoint } from "./geometry.ts";
import type { Outline } from "./terrain-kinds.ts";
import { cosF, sinF } from "./trig.ts";

export type OutlineSize = { outline: Outline; width: number; depth: number };
type Blob = Exclude<Outline, "oval" | "rounded-rect" | "half-oval" | "shore">;

// req: terrain.outline
export const BLOB_FACTORS: Record<Blob, readonly number[]> = {
  "blob-1": [1.0, 0.8, 0.95, 0.7, 1.0, 0.85, 0.9, 0.75],
  "blob-2": [0.9, 1.0, 0.7, 0.85, 1.0, 0.65, 0.95, 0.8],
  "blob-3": [1.0, 0.7, 0.9, 1.0, 0.75, 0.95, 0.7, 0.9],
};

const DEGREE = 10;
const CORNER_RADIUS = 0.2;
const BLOB_ROUNDS = 3;
const SHORE_WAVE_LENGTH = 160;
const SHORE_DIP = 1 / 8;
/** Samples per wave of the shore: every 10°, so crests and troughs are among them. */
const SHORE_STEPS = 36;
const FULL_TURN = 3600;

// req: terrain.outline
/** The outline at facing 0, centred on the origin, counter-clockwise from +x. */
export function outlinePolygon(size: OutlineSize): PlanePoint[] {
  switch (size.outline) {
    case "oval":
      return oval(size.width / 2, size.depth / 2);
    case "rounded-rect":
      return roundedRect(size.width / 2, size.depth / 2);
    case "half-oval":
      return halfOval(size.width / 2, size.depth);
    case "shore":
      return shore(size.width, size.depth);
    default:
      return blob(BLOB_FACTORS[size.outline], size.width / 2, size.depth / 2);
  }
}

// req: ground.height
/**
 * The outline's edge as an open line, without its flat side: a half oval's flat side closes its
 * polygon, a shore's opens it.
 */
export function outlineEdge(size: OutlineSize): PlanePoint[] {
  const points = outlinePolygon(size);
  switch (size.outline) {
    case "half-oval":
      return points;
    case "shore":
      return [...points.slice(1), itemAt(points, 0)];
    default:
      return closedRing(points);
  }
}

/** The point at `degrees` counter-clockwise from +x on the ellipse of semi-axes a and b. */
function onEllipse(degrees: number, a: number, b: number): PlanePoint {
  const facing = degrees * DEGREE;
  return { x: a * cosF(facing), y: b * sinF(facing) };
}

function oval(a: number, b: number): PlanePoint[] {
  return Array.from({ length: 360 }, (_, degree) => onEllipse(degree, a, b));
}

function roundedRect(a: number, b: number): PlanePoint[] {
  const r = CORNER_RADIUS * 2 * Math.min(a, b);
  const centres = [
    { x: a - r, y: b - r },
    { x: r - a, y: b - r },
    { x: r - a, y: r - b },
    { x: a - r, y: r - b },
  ];
  return centres.flatMap((centre, corner) =>
    Array.from({ length: 90 }, (_, step) => {
      const p = onEllipse(corner * 90 + step, r, r);
      return { x: centre.x + p.x, y: centre.y + p.y };
    }),
  );
}

// req: terrain.flat-side
/** The upper half of the ellipse of semi-axes a and b centred on the flat side's middle. */
function halfOval(a: number, b: number): PlanePoint[] {
  return Array.from({ length: 181 }, (_, degree) => {
    const p = onEllipse(degree, a, b);
    return { x: p.x, y: p.y - b / 2 };
  });
}

// req: terrain.flat-side
/** The flat side, then the wavy front from right to left, sampled where `cosF` has the angle. */
function shore(width: number, depth: number): PlanePoint[] {
  const waves = Math.max(1, Math.round(width / SHORE_WAVE_LENGTH));
  const samples = waves * SHORE_STEPS;
  const front = Array.from({ length: samples + 1 }, (_, i) => {
    const step = samples - i;
    const facing = ((FULL_TURN * step) / SHORE_STEPS) % FULL_TURN;
    const dip = depth * SHORE_DIP * (1 - cosF(facing));
    return { x: width * (step / samples - 1 / 2), y: depth / 2 - dip };
  });
  return [{ x: -width / 2, y: -depth / 2 }, { x: width / 2, y: -depth / 2 }, ...front];
}

function blob(factors: readonly number[], a: number, b: number): PlanePoint[] {
  const points = factors.map((factor, k) => onEllipse(k * 45, factor * a, factor * b));
  return chaikin(points, BLOB_ROUNDS, { closed: true });
}

// req: terrain.outline
/**
 * Chaikin corner cutting: each round replaces every edge by its points at 1/4 and 3/4. An open
 * line keeps its first and last points in place of the cuts next to them.
 */
export function chaikin(
  points: readonly PlanePoint[],
  rounds: number,
  { closed }: { closed: boolean },
) {
  let result = [...points];
  for (let round = 0; round < rounds; round++) {
    result = cutCorners(result, { closed });
  }
  return result;
}

function cutCorners(points: readonly PlanePoint[], { closed }: { closed: boolean }): PlanePoint[] {
  const edges = closed ? points.length : points.length - 1;
  const cuts = Array.from({ length: edges }, (_, i) => {
    const p = itemAt(points, i);
    const q = itemAt(points, (i + 1) % points.length);
    return [lerp(p, q, 0.25), lerp(p, q, 0.75)];
  }).flat();
  if (!closed) {
    cuts[0] = itemAt(points, 0);
    cuts[cuts.length - 1] = lastOf(points);
  }
  return cuts;
}

function lerp(p: PlanePoint, q: PlanePoint, t: number): PlanePoint {
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}
