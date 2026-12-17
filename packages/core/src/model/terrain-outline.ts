import type { PlanePoint } from "./geometry.ts";
import type { Outline } from "./terrain-kinds.ts";
import { cosF, sinF } from "./trig.ts";

export type OutlineSize = { outline: Outline; width: number; depth: number };
type Blob = Exclude<Outline, "oval" | "rounded-rect">;

// req: terrain.outline
export const BLOB_FACTORS: Record<Blob, readonly number[]> = {
  "blob-1": [1.0, 0.8, 0.95, 0.7, 1.0, 0.85, 0.9, 0.75],
  "blob-2": [0.9, 1.0, 0.7, 0.85, 1.0, 0.65, 0.95, 0.8],
  "blob-3": [1.0, 0.7, 0.9, 1.0, 0.75, 0.95, 0.7, 0.9],
};

const FACINGS_PER_DEGREE = 10;
const CORNER_RADIUS = 0.2;
const BLOB_ROUNDS = 3;

// req: terrain.outline
/** The outline at facing 0, centred on the origin, counter-clockwise from +x. */
export function outlinePolygon(size: OutlineSize): PlanePoint[] {
  switch (size.outline) {
    case "oval":
      return oval(size.width / 2, size.depth / 2);
    case "rounded-rect":
      return roundedRect(size.width / 2, size.depth / 2);
    default:
      return blob(BLOB_FACTORS[size.outline], size.width / 2, size.depth / 2);
  }
}

/** The point at `degrees` counter-clockwise from +x on the ellipse of semi-axes a and b. */
function onEllipse(degrees: number, a: number, b: number): PlanePoint {
  const facing = degrees * FACINGS_PER_DEGREE;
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

function blob(factors: readonly number[], a: number, b: number): PlanePoint[] {
  const points = factors.map((factor, k) => onEllipse(k * 45, factor * a, factor * b));
  return chaikin(points, BLOB_ROUNDS, true);
}

// req: terrain.outline
/**
 * Chaikin corner cutting: each round replaces every edge by its points at 1/4 and 3/4. An open
 * line keeps its first and last points in place of the cuts next to them.
 */
export function chaikin(points: readonly PlanePoint[], rounds: number, closed: boolean) {
  let result = [...points];
  for (let round = 0; round < rounds; round++) {
    result = cutCorners(result, closed);
  }
  return result;
}

function cutCorners(points: readonly PlanePoint[], closed: boolean): PlanePoint[] {
  const edges = closed ? points.length : points.length - 1;
  const cuts = Array.from({ length: edges }, (_, i) => {
    const p = points[i] as PlanePoint;
    const q = points[(i + 1) % points.length] as PlanePoint;
    return [lerp(p, q, 0.25), lerp(p, q, 0.75)];
  }).flat();
  if (!closed) {
    cuts[0] = points[0] as PlanePoint;
    cuts[cuts.length - 1] = points[points.length - 1] as PlanePoint;
  }
  return cuts;
}

function lerp(p: PlanePoint, q: PlanePoint, t: number): PlanePoint {
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}
