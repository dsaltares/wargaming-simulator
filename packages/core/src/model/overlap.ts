import type { Base } from "./base.ts";
import { type Footprint, footprint } from "./footprint.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { EntityId } from "./ids.ts";
import { type Support, support } from "./support.ts";
import { cross, dot, isZero, neg, sub, type Vector } from "./vector.ts";

// req: state.overlap
/** How far each footprint shrinks before the test, so touching bases end up apart. */
export const OVERLAP_SLACK_MM = 0.05;
const MAX_ITERATIONS = 32;

// req: state.overlap
export function standsOverlap(a: Stand, b: Stand): boolean {
  if (a.id === b.id || boundingCirclesApart(a, b)) {
    return false;
  }
  return footprintsOverlap(footprint(a), footprint(b));
}

// req: state.overlap
/** Whether an overlap of the two stands counts: never for one stand, or within a close-order unit. */
export function blocks(a: Stand, b: Stand, state: GameState): boolean {
  return a.id !== b.id && !sameCloseOrderUnit(a.id, b.id, state);
}

// req: state.overlap
/** Whether the stand overlaps any of `stands` whose overlap with it counts (`blocks`). */
export function overlapsAnother(stand: Stand, stands: readonly Stand[], state: GameState): boolean {
  const partners = closeOrderPartners(stand.id, state);
  return stands.some((other) => !partners.has(other.id) && standsOverlap(stand, other));
}

function sameCloseOrderUnit(a: EntityId, b: EntityId, state: GameState): boolean {
  return closeOrderPartners(a, state).has(b);
}

function closeOrderPartners(id: EntityId, state: GameState): ReadonlySet<EntityId> {
  const unit = state.units.find(
    ({ formation, standIds }) => formation.type === "close-order" && standIds.includes(id),
  );
  return new Set(unit?.standIds ?? []);
}

// req: state.overlap
/** GJK on footprints shrunk by OVERLAP_SLACK_MM; not converging counts as an overlap. */
export function footprintsOverlap(a: Footprint, b: Footprint): boolean {
  const supportA = support(a, OVERLAP_SLACK_MM);
  const supportB = support(b, OVERLAP_SLACK_MM);
  const difference: Support = (d) => sub(supportA(d), supportB(neg(d)));
  const first = difference({ x: 1, y: 0 });
  let simplex: Vector[] = [first];
  let direction = neg(first);
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    if (isZero(direction)) {
      return true;
    }
    const next = difference(direction);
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
export function boundingRadius(base: Base): number {
  if (base.shape === "round") {
    return base.diameter / 2;
  }
  return Math.sqrt(base.width * base.width + base.depth * base.depth) / 2;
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
