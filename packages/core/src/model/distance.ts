import { type Footprint, footprint } from "./footprint.ts";
import type { Stand } from "./game-state.ts";
import type { PlanePoint } from "./geometry.ts";
import { footprintsOverlap } from "./overlap.ts";
import { type Support, support } from "./support.ts";
import { add, cross, dot, neg, scale, sub, type Vector } from "./vector.ts";

export type Distance = { distance: number; onA: PlanePoint; onB: PlanePoint };

const MAX_ITERATIONS = 64;
const TOLERANCE_MM = 1e-6;

/** A point of the Minkowski difference A − B, with the support points on A and B that made it. */
type Vertex = { w: Vector; a: Vector; b: Vector };
/** The simplex's point nearest the origin, as barycentric weights on the vertices that span it. */
type Nearest = { vertex: Vertex; weight: number }[];

// req: state.distance
export function standDistance(a: Stand, b: Stand): Distance {
  return footprintDistance(footprint(a), footprint(b));
}

// req: state.distance
export function standToPoint(stand: Stand, point: PlanePoint): Distance {
  return pointDistance(footprint(stand), point);
}

// req: state.distance
/**
 * Touching footprints are 0 apart at their contact; overlapping ones (state.overlap) are 0 apart
 * with both closest points at the midpoint of their centres.
 */
export function footprintDistance(a: Footprint, b: Footprint): Distance {
  const nearest = gjkDistance(support(a, 0), support(b, 0));
  if (nearest !== undefined && (apart(nearest) || !footprintsOverlap(a, b))) {
    return nearest;
  }
  return coincident(scale(add(centre(a), centre(b)), 0.5));
}

// req: state.distance
/** A point on or inside the footprint is 0 away, and its own closest point. */
export function pointDistance(shape: Footprint, point: PlanePoint): Distance {
  const nearest = gjkDistance(support(shape, 0), () => point);
  return nearest !== undefined && apart(nearest) ? nearest : coincident(point);
}

function apart({ distance }: Distance): boolean {
  return distance >= TOLERANCE_MM;
}

/**
 * GJK distance; undefined when the origin is strictly inside the difference (A and B share area).
 * With the origin on the simplex's boundary it converges to 0 at a point the shapes share, which
 * may also be inside both: callers tell touching from overlapping.
 */
function gjkDistance(supportA: Support, supportB: Support): Distance | undefined {
  const vertexAlong = (d: Vector): Vertex => {
    const a = supportA(d);
    const b = supportB(neg(d));
    return { w: sub(a, b), a, b };
  };
  let nearest: Nearest = [{ vertex: vertexAlong({ x: 1, y: 0 }), weight: 1 }];
  let length = lengthOf(combine(nearest, "w"));
  for (let i = 0; i < MAX_ITERATIONS && length > 0; i++) {
    const v = combine(nearest, "w");
    const next = vertexAlong(neg(v));
    if (length - dot(next.w, v) / length < TOLERANCE_MM) {
      break;
    }
    const step = nearestToOrigin([...nearest.map(({ vertex }) => vertex), next]);
    if (step === "inside") {
      return undefined;
    }
    const stepLength = lengthOf(combine(step, "w"));
    const improvement = length - stepLength;
    nearest = step;
    length = stepLength;
    if (improvement < TOLERANCE_MM) {
      break;
    }
  }
  return { distance: length, onA: combine(nearest, "a"), onB: combine(nearest, "b") };
}

function nearestToOrigin(vertices: Vertex[]): Nearest | "inside" {
  const [p, q, r] = vertices;
  if (p === undefined || q === undefined) {
    throw new Error("GJK distance keeps one to three vertices");
  }
  if (r === undefined) {
    return nearestOnSegment(p, q);
  }
  if (originStrictlyInside(p.w, q.w, r.w)) {
    return "inside";
  }
  const candidates = [nearestOnSegment(p, q), nearestOnSegment(q, r), nearestOnSegment(r, p)];
  return candidates.reduce((best, candidate) =>
    lengthOf(combine(candidate, "w")) < lengthOf(combine(best, "w")) ? candidate : best,
  );
}

function nearestOnSegment(p: Vertex, q: Vertex): Nearest {
  const edge = sub(q.w, p.w);
  const squared = dot(edge, edge);
  const t = squared === 0 ? 0 : -dot(p.w, edge) / squared;
  if (t <= 0) {
    return [{ vertex: p, weight: 1 }];
  }
  if (t >= 1) {
    return [{ vertex: q, weight: 1 }];
  }
  return [
    { vertex: p, weight: 1 - t },
    { vertex: q, weight: t },
  ];
}

function originStrictlyInside(p: Vector, q: Vector, r: Vector): boolean {
  const sides = [cross(sub(q, p), neg(p)), cross(sub(r, q), neg(q)), cross(sub(p, r), neg(r))];
  return sides.every((side) => side > 0) || sides.every((side) => side < 0);
}

function combine(nearest: Nearest, key: keyof Vertex): Vector {
  return nearest.reduce((sum, { vertex, weight }) => add(sum, scale(vertex[key], weight)), {
    x: 0,
    y: 0,
  });
}

function lengthOf(v: Vector): number {
  return Math.sqrt(dot(v, v));
}

function centre(shape: Footprint): PlanePoint {
  if (shape.kind !== "polygon") {
    return shape.centre;
  }
  const sum = shape.points.reduce((total, point) => add(total, point), { x: 0, y: 0 });
  return scale(sum, 1 / shape.points.length);
}

function coincident(point: PlanePoint): Distance {
  return { distance: 0, onA: point, onB: point };
}
