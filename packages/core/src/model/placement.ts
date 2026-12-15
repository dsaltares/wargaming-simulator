import { onTableLimits, roundMm } from "./clamp.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { overlapsAnother } from "./overlap.ts";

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
    !members.some((stand) => overlapsAnother(movedBy(stand, step), others));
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
  const diff = (facing - stand.facing + 3600) % 3600;
  const clockwise = diff <= 1800;
  const steps = clockwise ? diff : 3600 - diff;
  const direction = clockwise ? 1 : -1;
  for (let k = steps; k > 0; k--) {
    const step = (stand.facing + direction * k + 3600) % 3600;
    if (isFreeFacing(state, stand, step)) {
      return step;
    }
  }
  return stand.facing;
}

function isFreeFacing(state: GameState, stand: Stand, facing: number): boolean {
  const { minX, maxX, minY, maxY } = onTableLimits(state.table, stand.base, facing);
  const { x, y } = stand.position;
  if (x < minX || x > maxX || y < minY || y > maxY) {
    return false;
  }
  return !overlapsAnother({ ...stand, facing }, state.stands);
}
