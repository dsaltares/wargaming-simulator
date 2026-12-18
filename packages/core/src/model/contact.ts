import { roundPosition } from "./clamp.ts";
import { footprint } from "./footprint.ts";
import { unitFacing, unitStands } from "./formation.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { type GroupTurn, moveGroup, moveGroupFrom, turnedGroup } from "./placement.ts";
import { cosF, sinF } from "./trig.ts";
import type { Unit } from "./unit.ts";
import { add, dot, scale, sub, type Vector } from "./vector.ts";
import { wheelFrame } from "./wheel.ts";

/** A side of a unit's block or of a skirmish rect stand; `outward` is a facing in tenths, 0–3599. */
export type ContactEdge = { a: PlanePoint; b: PlanePoint; outward: number };

/**
 * A snapped drop as one `units.move`: turn the dragged units by `turn` about `about` (a point of
 * their start place), then move them by `by`. `contact` is the touching stretch.
 */
export type Snap = {
  turn: number;
  about: Point;
  by: Point;
  contact: { from: PlanePoint; to: PlanePoint };
};

const SNAP_GAP_MM = 5;
const SNAP_TURN = 50;
const SNAP_SLIDE_MM = 5;
const MIN_SHARED_MM = 1;
const RETRY_PUSH_MM = 0.1;

// req: snap.edges
/** The unit's contact edges: its block's sides in close order, its rect stands' sides in skirmish. */
export function contactEdges(unit: Unit, stands: readonly Stand[]): ContactEdge[] {
  if (unit.formation.type === "close-order") {
    const facing = unitFacing(unit, stands);
    const { frontLeft, frontRight, rearLeft, rearRight } = wheelFrame([unit], stands);
    return sides(facing, [rearLeft, rearRight, frontRight, frontLeft]);
  }
  return unitStands(unit, stands).flatMap((stand) => {
    const shape = footprint(stand);
    return stand.base.shape === "rect" && shape.kind === "polygon"
      ? sides(stand.facing, shape.points)
      : [];
  });
}

/** The sides of a rectangle given back-left, back-right, front-right, front-left. */
function sides(facing: number, corners: readonly PlanePoint[]): ContactEdge[] {
  const [backLeft, backRight, frontRight, frontLeft] = corners as [
    PlanePoint,
    PlanePoint,
    PlanePoint,
    PlanePoint,
  ];
  return [
    { a: frontLeft, b: frontRight, outward: facing },
    { a: frontRight, b: backRight, outward: turned(facing, 900) },
    { a: backRight, b: backLeft, outward: turned(facing, 1800) },
    { a: backLeft, b: frontLeft, outward: turned(facing, 2700) },
  ];
}

function turned(facing: number, by: number): number {
  return (((facing + by) % 3600) + 3600) % 3600;
}

type Candidate = {
  snap: Snap;
  /** The target edge's outward direction: away from it, toward the dragged edge. */
  normal: Vector;
  /** The unrounded `by`. */
  exactBy: PlanePoint;
  motion: number;
  targetIndex: number;
  draggedIndex: number;
};

/** `axis`: the facing line of a straight (Shift) drag, which snaps only along it. */
export type SnapOptions = { axis?: number };

// req: snap.contact, snap.align, snap.choice, snap.straight
/**
 * The snap of the listed units, drawn moved by `delta`, into contact with an unselected unit:
 * the nearest that leaves every dragged stand exactly where it puts it, or null.
 */
export function findSnap(
  state: GameState,
  unitIds: readonly EntityId[],
  delta: Point,
  { axis }: SnapOptions = {},
): Snap | null {
  const listed = new Set(unitIds);
  const dragged = state.units.filter(({ id }) => listed.has(id));
  const targets = state.units.filter(({ id }) => !listed.has(id));
  const candidates = dragged
    .flatMap((unit) =>
      contactEdges(unit, state.stands).flatMap((edge) =>
        targets.flatMap((target, targetIndex) =>
          contactEdges(target, state.stands).flatMap((targetEdge) => {
            const candidate = pairSnap(movedEdge(edge, delta), targetEdge, delta, axis);
            return candidate === null
              ? []
              : [{ ...candidate, targetIndex, draggedIndex: unitIds.indexOf(unit.id) }];
          }),
        ),
      ),
    )
    .sort(byPreference);
  return firstFree(state, unitIds, candidates);
}

// req: snap.choice
function byPreference(p: Candidate, q: Candidate): number {
  return (
    p.motion - q.motion ||
    Math.abs(p.snap.turn) - Math.abs(q.snap.turn) ||
    p.targetIndex - q.targetIndex ||
    p.draggedIndex - q.draggedIndex
  );
}

// req: snap.choice
// Rounding to 0.1 mm may leave a touching pair overlapping a hair: retry once pushed apart.
function firstFree(
  state: GameState,
  unitIds: readonly EntityId[],
  candidates: readonly Candidate[],
): Snap | null {
  for (const { snap, normal, exactBy } of candidates) {
    const pushed = roundPoint(add(exactBy, scale(normal, RETRY_PUSH_MM)));
    for (const by of [snap.by, pushed]) {
      if (landsExactly(state, unitIds, { about: snap.about, by: snap.turn }, by)) {
        return { ...snap, by };
      }
    }
  }
  return null;
}

// req: snap.choice
/** Whether `units.move` of the units with this turn and offset steps nothing back. */
function landsExactly(
  state: GameState,
  unitIds: readonly EntityId[],
  turn: GroupTurn,
  by: Point,
): boolean {
  if (turn.by === 0) {
    const standIds = state.units
      .filter(({ id }) => unitIds.includes(id))
      .flatMap(({ standIds: held }) => held);
    return samePoint(moveGroup(state, standIds, by), by);
  }
  const step = moveGroupFrom(state, turnedGroup(state, unitIds, turn), by);
  return step !== null && samePoint(step, by);
}

type Pair = Omit<Candidate, "targetIndex" | "draggedIndex">;

// req: snap.contact, snap.align, snap.straight
/** The snap that turns `dragged` parallel to `target` and moves it to touch, or null. */
function pairSnap(
  dragged: ContactEdge,
  target: ContactEdge,
  delta: Point,
  axis: number | undefined,
): Pair | null {
  const turn = squaringTurn(dragged.outward, target.outward);
  if (turn === null || !facesAlong(turn, target.outward, axis)) {
    return null;
  }
  const normal = direction(target.outward);
  const along = unitAlong(target);
  const mid = midpoint(dragged);
  const targetMid = midpoint(target);
  const gap = dot(sub(mid, targetMid), normal);
  if (gap < 0 || gap > SNAP_GAP_MM) {
    return null;
  }
  const reach = { dragged: length(dragged) / 2, target: length(target) / 2 };
  const offset = dot(sub(mid, targetMid), along);
  const slide = axis === undefined ? alignShift(offset, reach) : 0;
  const shared = sharedStretch(offset + slide, reach);
  if (shared.max - shared.min < MIN_SHARED_MM) {
    return null;
  }
  const move = add(scale(normal, -gap), scale(along, slide));
  const exactBy = add(delta, move);
  return {
    snap: {
      turn,
      about: roundPoint(sub(mid, delta)),
      by: roundPoint(exactBy),
      contact: {
        from: add(targetMid, scale(along, shared.min)),
        to: add(targetMid, scale(along, shared.max)),
      },
    },
    normal,
    exactBy,
    motion: Math.sqrt(dot(move, move)),
  };
}

// req: snap.contact
/** The turn that makes the outward directions exactly opposite, if they are within 5°. */
function squaringTurn(dragged: number, target: number): number | null {
  const turn = turned(target - dragged, 0) - 1800;
  return Math.abs(turn) <= SNAP_TURN ? turn : null;
}

// req: snap.straight
/** Whether a pair may snap on a straight drag: already square, the target facing along the line. */
function facesAlong(turn: number, targetOutward: number, axis: number | undefined): boolean {
  return axis === undefined || (turn === 0 && turned(targetOutward - axis, 0) % 1800 === 0);
}

type Reach = { dragged: number; target: number };

// req: snap.align
/** The shortest slide along the target edge that lines up an end or the midpoints, or 0. */
function alignShift(offset: number, reach: Reach): number {
  const shifts = [
    -reach.target - (offset - reach.dragged),
    reach.target - (offset + reach.dragged),
    -offset,
  ];
  const shortest = shifts.reduce((best, shift) =>
    Math.abs(shift) < Math.abs(best) ? shift : best,
  );
  return Math.abs(shortest) <= SNAP_SLIDE_MM ? shortest : 0;
}

// req: snap.choice
/** The stretch, along the target edge from its midpoint, that both edges cover. */
function sharedStretch(offset: number, reach: Reach): { min: number; max: number } {
  return {
    min: Math.max(-reach.target, offset - reach.dragged),
    max: Math.min(reach.target, offset + reach.dragged),
  };
}

function movedEdge(edge: ContactEdge, by: Point): ContactEdge {
  return { ...edge, a: add(edge.a, by), b: add(edge.b, by) };
}

function direction(facing: number): Vector {
  return { x: sinF(facing), y: cosF(facing) };
}

function unitAlong({ a, b }: ContactEdge): Vector {
  return scale(sub(b, a), 1 / length({ a, b }));
}

function length({ a, b }: { a: PlanePoint; b: PlanePoint }): number {
  const side = sub(b, a);
  return Math.sqrt(dot(side, side));
}

function midpoint({ a, b }: ContactEdge): PlanePoint {
  return scale(add(a, b), 0.5);
}

function roundPoint({ x, y }: PlanePoint): Point {
  return { x: roundPosition(x), y: roundPosition(y) };
}

function samePoint(p: Point, q: Point): boolean {
  return p.x === q.x && p.y === q.y;
}
