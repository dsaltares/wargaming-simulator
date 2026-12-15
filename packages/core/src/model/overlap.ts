import type { Base } from "./base.ts";
import { type Footprint, footprint } from "./footprint.ts";
import type { Stand } from "./game-state.ts";
import type { PlanePoint } from "./geometry.ts";

// req: state.overlap
/** How far each footprint shrinks before the test, so touching bases end up apart. */
export const OVERLAP_SLACK_MM = 0.05;
const MAX_ITERATIONS = 32;

type Vector = PlanePoint;
type Support = (direction: Vector) => Vector;

// req: state.overlap
/** Whether the two stands' bases overlap; a stand never overlaps itself. */
export function standsOverlap(a: Stand, b: Stand): boolean {
  if (a.id === b.id || boundingCirclesApart(a, b)) {
    return false;
  }
  return footprintsOverlap(footprint(a), footprint(b));
}

// req: state.overlap
/** Whether the stand's base overlaps any other stand in `stands`. */
export function overlapsAnother(stand: Stand, stands: readonly Stand[]): boolean {
  return stands.some((other) => standsOverlap(stand, other));
}

// req: state.overlap
/**
 * GJK on footprints shrunk by OVERLAP_SLACK_MM. Each shrunk shape lies strictly inside its
 * footprint and reaches, in every direction, within OVERLAP_SLACK_MM of its edge: touching
 * footprints never overlap, and footprints crossing by more than twice the slack always do.
 * Not converging within MAX_ITERATIONS counts as an overlap.
 */
export function footprintsOverlap(a: Footprint, b: Footprint): boolean {
  const supportA = shrunkSupport(a);
  const supportB = shrunkSupport(b);
  const support: Support = (d) => sub(supportA(d), supportB(neg(d)));
  const first = support({ x: 1, y: 0 });
  let simplex: Vector[] = [first];
  let direction = neg(first);
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    if (isZero(direction)) {
      return true;
    }
    const next = support(direction);
    if (dot(next, direction) < 0) {
      return false;
    }
    const step = nearestFeature([...simplex, next]);
    if (step === "contains-origin") {
      return true;
    }
    simplex = step.simplex;
    direction = step.direction;
  }
  return true;
}

// req: state.overlap
function boundingCirclesApart(a: Stand, b: Stand): boolean {
  const reach = boundingRadius(a.base) + boundingRadius(b.base);
  const dx = a.position.x - b.position.x;
  const dy = a.position.y - b.position.y;
  return dx * dx + dy * dy > reach * reach;
}

/** Half the diagonal of the base's unturned bounding box (its radius, for a round base). */
function boundingRadius(base: Base): number {
  if (base.shape === "round") {
    return base.diameter / 2;
  }
  return Math.sqrt(base.width * base.width + base.depth * base.depth) / 2;
}

function shrunkSupport(shape: Footprint): Support {
  switch (shape.kind) {
    case "polygon":
      return polygonSupport(shrinkPolygon(shape.points));
    case "circle":
      return circleSupport(shape.centre, shape.r - OVERLAP_SLACK_MM);
    case "ellipse":
      return ellipseSupport({
        ...shape,
        a: shape.a - OVERLAP_SLACK_MM,
        b: shape.b - OVERLAP_SLACK_MM,
      });
  }
}

/** Moves each corner OVERLAP_SLACK_MM inward along the bisector of its angle. */
function shrinkPolygon(points: readonly PlanePoint[]): PlanePoint[] {
  return points.map((point, i) => {
    const previous = points[(i + points.length - 1) % points.length] ?? point;
    const next = points[(i + 1) % points.length] ?? point;
    const inward = unit(add(unit(sub(previous, point)), unit(sub(next, point))));
    return add(point, scale(inward, OVERLAP_SLACK_MM));
  });
}

function polygonSupport(points: readonly PlanePoint[]): Support {
  return (d) =>
    points.reduce((best, point) => (dot(point, d) > dot(best, d) ? point : best), points[0] ?? d);
}

function circleSupport(centre: PlanePoint, r: number): Support {
  return (d) => add(centre, scale(unit(d), r));
}

type Ellipse = Extract<Footprint, { kind: "ellipse" }>;

/** The ellipse's farthest point along d: in local axes (a²·du, b²·dv) / √(a²·du² + b²·dv²). */
function ellipseSupport({ centre, a, b, cos, sin }: Ellipse): Support {
  return (d) => {
    const du = d.x * cos - d.y * sin;
    const dv = d.x * sin + d.y * cos;
    const length = Math.sqrt(a * a * du * du + b * b * dv * dv);
    if (length === 0) {
      return centre;
    }
    const u = (a * a * du) / length;
    const v = (b * b * dv) / length;
    return { x: centre.x + u * cos + v * sin, y: centre.y - u * sin + v * cos };
  };
}

type Step = { simplex: Vector[]; direction: Vector } | "contains-origin";

/** The simplex feature nearest the origin (A is the newest point) and the direction toward it. */
function nearestFeature(simplex: Vector[]): Step {
  const [c, b, a] = simplex.length === 3 ? simplex : [undefined, ...simplex];
  if (a === undefined || b === undefined) {
    throw new Error("GJK keeps two or three points");
  }
  if (c === undefined || cross(sub(b, a), sub(c, a)) === 0) {
    return nearestOnLine(b, a);
  }
  const ao = neg(a);
  const abNormal = outwardNormal(sub(b, a), sub(c, a));
  if (dot(abNormal, ao) > 0) {
    return { simplex: [b, a], direction: abNormal };
  }
  const acNormal = outwardNormal(sub(c, a), sub(b, a));
  if (dot(acNormal, ao) > 0) {
    return { simplex: [c, a], direction: acNormal };
  }
  return "contains-origin";
}

function nearestOnLine(b: Vector, a: Vector): Step {
  const ab = sub(b, a);
  const ao = neg(a);
  if (dot(ab, ao) <= 0) {
    return { simplex: [a], direction: ao };
  }
  const normal = { x: ab.y, y: -ab.x };
  const towardOrigin = dot(normal, ao);
  if (towardOrigin === 0) {
    return "contains-origin";
  }
  return { simplex: [b, a], direction: towardOrigin > 0 ? normal : neg(normal) };
}

/** A normal to `edge` pointing away from `other` (both relative to the edge's start). */
function outwardNormal(edge: Vector, other: Vector): Vector {
  const normal = { x: edge.y, y: -edge.x };
  return dot(normal, other) > 0 ? neg(normal) : normal;
}

function add(p: Vector, q: Vector): Vector {
  return { x: p.x + q.x, y: p.y + q.y };
}

function sub(p: Vector, q: Vector): Vector {
  return { x: p.x - q.x, y: p.y - q.y };
}

function neg(p: Vector): Vector {
  return { x: -p.x, y: -p.y };
}

function scale(p: Vector, k: number): Vector {
  return { x: p.x * k, y: p.y * k };
}

function dot(p: Vector, q: Vector): number {
  return p.x * q.x + p.y * q.y;
}

function cross(p: Vector, q: Vector): number {
  return p.x * q.y - p.y * q.x;
}

function isZero(p: Vector): boolean {
  return p.x === 0 && p.y === 0;
}

function unit(p: Vector): Vector {
  const length = Math.sqrt(dot(p, p));
  return length === 0 ? p : scale(p, 1 / length);
}
