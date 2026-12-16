import type { Base } from "./base.ts";
import { isOnTable, onTableLimits, roundMm } from "./clamp.ts";
import { slotCentres, unitCentre, unitFacing, unitStands } from "./formation.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { overlapsAnother } from "./overlap.ts";
import { cosF, sinF } from "./trig.ts";
import type { Unit } from "./unit.ts";

type Range = { min: number; max: number };

// req: state.move-group
// req: state.contact
/** The offset the listed stands end up moving by. */
export function moveGroup(state: GameState, ids: readonly EntityId[], by: Point): Point {
  const listed = new Set(ids);
  const members = state.stands.filter(({ id }) => listed.has(id));
  const others = state.stands.filter(({ id }) => !listed.has(id));
  const delta = clampGroupDelta(state, members, by);
  const isFree = (step: Point) =>
    !members.some((stand) => overlapsAnother(movedBy(stand, step), others, state));
  if (isFree(delta)) {
    return delta;
  }
  const n = Math.ceil(Math.sqrt(delta.x * delta.x + delta.y * delta.y));
  for (let k = n - 1; k > 0; k--) {
    const step = { x: roundMm((delta.x * k) / n), y: roundMm((delta.y * k) / n) };
    if (isFree(step)) {
      return step;
    }
  }
  return { x: 0, y: 0 };
}

// req: state.move-group
function clampGroupDelta(state: GameState, members: readonly Stand[], by: Point): Point {
  let rangeX: Range = { min: -Infinity, max: Infinity };
  let rangeY: Range = { min: -Infinity, max: Infinity };
  for (const { base, facing, position } of members) {
    const limits = onTableLimits(state.table, base, facing);
    rangeX = intersect(rangeX, { min: limits.minX - position.x, max: limits.maxX - position.x });
    rangeY = intersect(rangeY, { min: limits.minY - position.y, max: limits.maxY - position.y });
  }
  return { x: clampTo(by.x, rangeX), y: clampTo(by.y, rangeY) };
}

function intersect(a: Range, b: Range): Range {
  return { min: Math.max(a.min, b.min), max: Math.min(a.max, b.max) };
}

function clampTo(value: number, { min, max }: Range): number {
  return roundMm(Math.min(Math.max(value, min), max));
}

function movedBy(stand: Stand, by: Point): Stand {
  return { ...stand, position: { x: stand.position.x + by.x, y: stand.position.y + by.y } };
}

// req: state.move-group
/** The state with every listed stand moved by `delta`; the other stands are shared unchanged. */
export function withGroupMoved(
  state: GameState,
  ids: readonly EntityId[],
  delta: Point,
): GameState {
  const listed = new Set(ids);
  return {
    ...state,
    stands: state.stands.map((stand) => (listed.has(stand.id) ? movedBy(stand, delta) : stand)),
  };
}

// req: state.rotate-stand
// req: state.contact
/** The facing the stand ends at when turned toward `facing`: the free facing closest to it. */
export function rotateStand(state: GameState, id: EntityId, facing: number): number {
  const stand = state.stands.find((candidate) => candidate.id === id);
  if (stand === undefined) {
    return facing;
  }
  const delta = closestFreeTurn(stand.facing, facing, (step) =>
    isFreeFacing(state, stand, turnedFacing(stand.facing, step)),
  );
  return turnedFacing(stand.facing, delta);
}

function isFreeFacing(state: GameState, stand: Stand, facing: number): boolean {
  const turned = { ...stand, facing };
  return isOnTable(state.table, turned) && !overlapsAnother(turned, state.stands, state);
}

// req: state.rotate-stand
// req: state.rotate-unit
/**
 * The turn Δ, in 0.1° steps the shorter way from `from` toward `to`, closest to the target for
 * which `isFree` holds; 0 if none does.
 */
function closestFreeTurn(from: number, to: number, isFree: (delta: number) => boolean): number {
  const diff = (to - from + 3600) % 3600;
  const clockwise = diff <= 1800;
  const steps = clockwise ? diff : 3600 - diff;
  const direction = clockwise ? 1 : -1;
  for (let k = steps; k > 0; k--) {
    if (isFree(direction * k)) {
      return direction * k;
    }
  }
  return 0;
}

function turnedFacing(facing: number, delta: number): number {
  return (((facing + delta) % 3600) + 3600) % 3600;
}

// req: state.turn-point
/** `point` turned about `centre` by Δ tenths of a degree, clockwise, rounded to whole mm. */
export function turnPoint(point: Point, centre: PlanePoint, delta: number): Point {
  const sin = sinF(turnedFacing(0, delta));
  const cos = cosF(turnedFacing(0, delta));
  const x = point.x - centre.x;
  const y = point.y - centre.y;
  return {
    x: roundMm(centre.x + x * cos + y * sin),
    y: roundMm(centre.y - x * sin + y * cos),
  };
}

// req: state.rotate-unit
// req: state.contact
/**
 * The unit's stands, in `standIds` order, turned about its centre toward `facing`: at the free
 * step closest to it, or unturned if none is free. The unit's own stands never block it.
 */
export function rotateUnit(state: GameState, unitId: EntityId, facing: number): Stand[] {
  const unit = state.units.find(({ id }) => id === unitId);
  if (unit === undefined) {
    throw new Error(`No unit with ID ${unitId}`);
  }
  const members = unitStands(unit, state.stands);
  const listed = new Set(unit.standIds);
  const others = state.stands.filter(({ id }) => !listed.has(id));
  const centre = unitCentre(unit, state.stands);
  const isFree = (stands: readonly Stand[]) =>
    stands.every(
      (stand) => isOnTable(state.table, stand) && !overlapsAnother(stand, others, state),
    );
  const delta = closestFreeTurn(unitFacing(unit, state.stands), facing, (step) =>
    isFree(turnedStands(unit, members, centre, step)),
  );
  return delta === 0 ? members : turnedStands(unit, members, centre, delta);
}

// req: state.rotate-unit
/** Close order turns slot 0 and lays the block out from it; skirmish turns every centre. */
function turnedStands(
  unit: Unit,
  members: readonly Stand[],
  centre: PlanePoint,
  delta: number,
): Stand[] {
  const [first] = members;
  if (unit.formation.type === "skirmish" || first === undefined) {
    return members.map((stand) => ({
      ...stand,
      position: turnPoint(stand.position, centre, delta),
      facing: turnedFacing(stand.facing, delta),
    }));
  }
  const facing = turnedFacing(first.facing, delta);
  const anchor = turnPoint(first.position, centre, delta);
  const slots = slotCentres(anchor, facing, first.base, unit.formation.files, members.length);
  return members.map((stand, i) => ({ ...stand, facing, position: slots[i] ?? anchor }));
}

const SPOT_GRID_MM = 5;

type GridOffset = { i: number; j: number };

// req: add.place
/**
 * The nearest centre, within one 5 mm grid step, at which the base lies on the table and overlaps
 * no stand: `from` first, then grid rings of growing Chebyshev radius. `null` if none is free.
 */
export function findFreeSpot(
  state: GameState,
  base: Base,
  facing: number,
  from: Point,
): Point | null {
  const limits = onTableLimits(state.table, base, facing);
  if (limits.minX > limits.maxX || limits.minY > limits.maxY) {
    return null;
  }
  const isFreeAt = (position: Point) => {
    const probe = { id: "", base, facing, position };
    return isOnTable(state.table, probe) && !overlapsAnother(probe, state.stands, state);
  };
  const reach = Math.max(
    Math.abs(limits.minX - from.x),
    Math.abs(limits.maxX - from.x),
    Math.abs(limits.minY - from.y),
    Math.abs(limits.maxY - from.y),
  );
  const lastRing = Math.ceil(reach / SPOT_GRID_MM);
  for (let radius = 0; radius <= lastRing; radius++) {
    const spot = ringOffsets(radius)
      .map(({ i, j }) => ({ x: from.x + i * SPOT_GRID_MM, y: from.y + j * SPOT_GRID_MM }))
      .find(isFreeAt);
    if (spot !== undefined) {
      return spot;
    }
  }
  return null;
}

/** The grid offsets at Chebyshev distance `radius`, nearest first; ties: lower y, then lower x. */
function ringOffsets(radius: number): GridOffset[] {
  if (radius === 0) {
    return [{ i: 0, j: 0 }];
  }
  const offsets: GridOffset[] = [];
  for (let k = -radius; k <= radius; k++) {
    offsets.push({ i: k, j: -radius }, { i: k, j: radius });
    if (Math.abs(k) < radius) {
      offsets.push({ i: -radius, j: k }, { i: radius, j: k });
    }
  }
  return offsets.sort(
    (p, q) => p.i * p.i + p.j * p.j - (q.i * q.i + q.j * q.j) || p.j - q.j || p.i - q.i,
  );
}
