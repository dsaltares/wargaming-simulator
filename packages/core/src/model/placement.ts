import { isOnTable, onTableLimits, roundPosition } from "./clamp.ts";
import {
  closeOrderLayout,
  laidOutInCloseOrder,
  unitCentre,
  unitFacing,
  unitStands,
} from "./formation.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { overlapsAnother } from "./overlap.ts";
import { cosF, sinF } from "./trig.ts";
import type { Unit } from "./unit.ts";
import { type WheelPivot, wheelFrame, wheelFrameCentre } from "./wheel.ts";

type Range = { min: number; max: number };

/** A turn of a group: `by` tenths of a degree, positive clockwise, about the point `about`. */
export type GroupTurn = { about: PlanePoint; by: number };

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
  return closestFreeStep(delta, isFree) ?? { x: 0, y: 0 };
}

// req: state.move-turn
/** Where `turn` puts the listed units' stands, unit by unit in `standIds` order, with no stepping. */
export function turnedGroup(
  state: GameState,
  unitIds: readonly EntityId[],
  turn: GroupTurn,
): Stand[] {
  return unitsOf(state, unitIds).flatMap((unit) => {
    const stands = unitStands(unit, state.stands);
    return turn.by === 0 ? stands : turnedStands(unit, stands, turn.about, turn.by);
  });
}

// req: state.move-turn
// req: state.contact
/**
 * The offset `turned` (already turned in place) end up moving by, as `moveGroup` steps back
 * toward its start; `null` if no step, 0 included, leaves them on the table and free.
 */
export function moveGroupFrom(state: GameState, turned: readonly Stand[], by: Point): Point | null {
  const listed = new Set(turned.map(({ id }) => id));
  const others = state.stands.filter(({ id }) => !listed.has(id));
  const isFree = (step: Point) =>
    turned.every((stand) => {
      const moved = movedBy(stand, step);
      return isOnTable(state.table, moved) && !overlapsAnother(moved, others, state);
    });
  return closestFreeStep(clampGroupDelta(state, turned, by), isFree);
}

// req: state.move-turn
/** The listed units' stands turned by `turn` and moved by `by`, exactly, as a snapped drag draws them. */
export function turnedAndMoved(
  state: GameState,
  unitIds: readonly EntityId[],
  turn: GroupTurn,
  by: Point,
): Stand[] {
  return turnedGroup(state, unitIds, turn).map((stand) => movedBy(stand, by));
}

/** The step from `delta` back toward 0, in steps of about 1 mm, closest to `delta` that is free. */
function closestFreeStep(delta: Point, isFree: (step: Point) => boolean): Point | null {
  const n = Math.ceil(Math.sqrt(delta.x * delta.x + delta.y * delta.y));
  for (let k = n; k > 0; k--) {
    const step =
      k === n
        ? delta
        : { x: roundPosition((delta.x * k) / n), y: roundPosition((delta.y * k) / n) };
    if (isFree(step)) {
      return step;
    }
  }
  const still = { x: 0, y: 0 };
  return isFree(still) ? still : null;
}

// req: drag.straight
/**
 * `by` projected onto the line of `facing`, shortened along that line so every listed stand
 * stays on the table, rounded to 0.1 mm.
 */
export function straightOffset(
  state: GameState,
  ids: readonly EntityId[],
  by: Point,
  facing: number,
): Point {
  const listed = new Set(ids);
  const range = offsetRange(
    state,
    state.stands.filter(({ id }) => listed.has(id)),
  );
  const direction = { x: sinF(facing), y: cosF(facing) };
  const along = intersect(alongLine(range.x, direction.x), alongLine(range.y, direction.y));
  const length = Math.min(Math.max(by.x * direction.x + by.y * direction.y, along.min), along.max);
  return { x: roundPosition(length * direction.x), y: roundPosition(length * direction.y) };
}

/** The lengths along a line whose `component` on an axis keeps that axis within `range`. */
function alongLine({ min, max }: Range, component: number): Range {
  if (component === 0) {
    return { min: -Infinity, max: Infinity };
  }
  const ends = [min / component, max / component];
  return { min: Math.min(...ends), max: Math.max(...ends) };
}

// req: state.move-group
function clampGroupDelta(state: GameState, members: readonly Stand[], by: Point): Point {
  const range = offsetRange(state, members);
  return { x: clampTo(by.x, range.x), y: clampTo(by.y, range.y) };
}

function intersect(a: Range, b: Range): Range {
  return { min: Math.max(a.min, b.min), max: Math.min(a.max, b.max) };
}

function clampTo(value: number, { min, max }: Range): number {
  return roundPosition(Math.min(Math.max(value, min), max));
}

// req: state.integers
function movedBy(stand: Stand, by: Point): Stand {
  const { x, y } = stand.position;
  return { ...stand, position: { x: roundPosition(x + by.x), y: roundPosition(y + by.y) } };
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
  const delta = closestFreeTurn(shorterTurn(stand.facing, facing), (step) =>
    isFreeFacing(state, stand, turnedFacing(stand.facing, step)),
  );
  return turnedFacing(stand.facing, delta);
}

function isFreeFacing(state: GameState, stand: Stand, facing: number): boolean {
  const turned = { ...stand, facing };
  return isOnTable(state.table, turned) && !overlapsAnother(turned, state.stands, state);
}

/** The turn Δ from `from` to `to` the shorter way, from -1799 to 1800. */
export function shorterTurn(from: number, to: number): number {
  const diff = (to - from + 3600) % 3600;
  return diff <= 1800 ? diff : diff - 3600;
}

// req: state.rotate-stand
// req: state.rotate-unit
// req: state.wheel-units
/**
 * The turn Δ, in 0.1° steps from 0 toward `target`, closest to the target for which `isFree`
 * holds; 0 if none does.
 */
function closestFreeTurn(target: number, isFree: (delta: number) => boolean): number {
  const direction = Math.sign(target);
  for (let k = Math.abs(target); k > 0; k--) {
    if (isFree(direction * k)) {
      return direction * k;
    }
  }
  return 0;
}

export function turnedFacing(facing: number, delta: number): number {
  return (((facing + delta) % 3600) + 3600) % 3600;
}

// req: state.turn-point
/** `point` turned about `centre` by Δ tenths of a degree, clockwise, rounded to 0.1 mm. */
export function turnPoint(point: Point, centre: PlanePoint, delta: number): Point {
  const sin = sinF(turnedFacing(0, delta));
  const cos = cosF(turnedFacing(0, delta));
  const x = point.x - centre.x;
  const y = point.y - centre.y;
  return {
    x: roundPosition(centre.x + x * cos + y * sin),
    y: roundPosition(centre.y - x * sin + y * cos),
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
  const turn = shorterTurn(unitFacing(unit, state.stands), facing);
  return turnUnits(state, [unit], unitCentre(unit, state.stands), turn);
}

// req: state.wheel-units
// req: state.contact
/**
 * The listed units' stands, unit by unit in `standIds` order, turned by `turn` about the
 * `pivot` corner of their wheel frame: at the free step closest to it, or unturned if none is.
 */
export function wheelUnits(
  state: GameState,
  unitIds: readonly EntityId[],
  pivot: WheelPivot,
  turn: number,
): Stand[] {
  const units = unitsOf(state, unitIds);
  const frame = wheelFrame(units, state.stands);
  return turnUnits(state, units, pivot === "left" ? frame.frontLeft : frame.frontRight, turn);
}

// req: state.turn-units
// req: state.contact
/** The listed units' stands turned by `turn` about the centre of their wheel frame, unrounded. */
export function turnUnitsAboutCentre(
  state: GameState,
  unitIds: readonly EntityId[],
  turn: number,
): Stand[] {
  const units = unitsOf(state, unitIds);
  return turnUnits(state, units, wheelFrameCentre(wheelFrame(units, state.stands)), turn);
}

function unitsOf(state: GameState, unitIds: readonly EntityId[]): Unit[] {
  return unitIds.map((unitId) => {
    const unit = state.units.find(({ id }) => id === unitId);
    if (unit === undefined) {
      throw new Error(`No unit with ID ${unitId}`);
    }
    return unit;
  });
}

/** The units' stands turned about `centre` toward Δ `turn`; listed stands never block each other. */
function turnUnits(
  state: GameState,
  units: readonly Unit[],
  centre: PlanePoint,
  turn: number,
): Stand[] {
  const listed = new Set(units.flatMap(({ standIds }) => standIds));
  const others = state.stands.filter(({ id }) => !listed.has(id));
  const members = units.map((unit) => ({ unit, stands: unitStands(unit, state.stands) }));
  const turned = (delta: number) =>
    members.flatMap(({ unit, stands }) =>
      delta === 0 ? stands : turnedStands(unit, stands, centre, delta),
    );
  const isFree = (stands: readonly Stand[]) =>
    stands.every(
      (stand) => isOnTable(state.table, stand) && !overlapsAnother(stand, others, state),
    );
  return turned(closestFreeTurn(turn, (step) => isFree(turned(step))));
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
  const slots = closeOrderLayout(anchor, facing, members, unit.formation.files);
  return members.map((stand, i) => ({ ...stand, facing, position: slots[i] ?? anchor }));
}

const SPOT_GRID_MM = 5;

type GridOffset = { i: number; j: number };

// req: state.placement, battle.place-aside
/**
 * The first offset on a 5 mm grid, in rings of growing Chebyshev radius, by which every one of
 * `stands` lies on the table and overlaps no other stand of the state; first with every moved
 * stand also passing `keeps`, then without. `null` if none is free.
 */
export function findFreeOffset(
  state: GameState,
  stands: readonly Stand[],
  keeps?: (stand: Stand) => boolean,
): Point | null {
  if (stands.length === 0) {
    return { x: 0, y: 0 };
  }
  const range = offsetRange(state, stands);
  if (range.x.min > range.x.max || range.y.min > range.y.max) {
    return null;
  }
  const listed = new Set(stands.map(({ id }) => id));
  const others = state.stands.filter(({ id }) => !listed.has(id));
  const isFree = (moved: Stand) =>
    isOnTable(state.table, moved) && !overlapsAnother(moved, others, state);
  const freeBy = (fits: (moved: Stand) => boolean) => (by: Point) =>
    stands.every((stand) => fits(movedBy(stand, by)));
  const kept =
    keeps === undefined
      ? null
      : firstOffset(
          range,
          freeBy((moved) => keeps(moved) && isFree(moved)),
        );
  return kept ?? firstOffset(range, freeBy(isFree));
}

/** The first offset of the rings, out to the edge of `range`, for which `isFree` holds. */
function firstOffset(range: { x: Range; y: Range }, isFree: (by: Point) => boolean): Point | null {
  const reach = Math.max(...[range.x, range.y].flatMap(({ min, max }) => [-min, max]));
  const lastRing = Math.ceil(reach / SPOT_GRID_MM);
  for (let radius = 0; radius <= lastRing; radius++) {
    const offset = ringOffsets(radius)
      .map(({ i, j }) => ({ x: i * SPOT_GRID_MM, y: j * SPOT_GRID_MM }))
      .find(isFree);
    if (offset !== undefined) {
      return offset;
    }
  }
  return null;
}

/** The offsets along each axis by which every stand stays on the table. */
function offsetRange(state: GameState, stands: readonly Stand[]): { x: Range; y: Range } {
  let x: Range = { min: -Infinity, max: Infinity };
  let y: Range = { min: -Infinity, max: Infinity };
  for (const { base, facing, position } of stands) {
    const limits = onTableLimits(state.table, base, facing);
    x = intersect(x, { min: limits.minX - position.x, max: limits.maxX - position.x });
    y = intersect(y, { min: limits.minY - position.y, max: limits.maxY - position.y });
  }
  return { x, y };
}

// req: state.placement
// req: state.close-order
/**
 * The unit's stands, in `standIds` order, laid out from slot 0 if close order, then moved by the
 * first free offset (`findFreeOffset`); `null` if no offset is free.
 */
export function placeNewUnit(
  state: GameState,
  unit: Unit,
  stands: readonly Stand[],
): Stand[] | null {
  const laidOut =
    unit.formation.type === "close-order"
      ? laidOutInCloseOrder(stands, unit.formation.files)
      : [...stands];
  const offset = findFreeOffset(state, laidOut);
  return offset === null ? null : laidOut.map((stand) => movedBy(stand, offset));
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

/** The state with each of `stands` replacing the stand of its ID; the rest shared unchanged. */
export function withStandsReplaced(state: GameState, stands: readonly Stand[]): GameState {
  const byId = new Map(stands.map((stand) => [stand.id, stand]));
  return { ...state, stands: state.stands.map((stand) => byId.get(stand.id) ?? stand) };
}
