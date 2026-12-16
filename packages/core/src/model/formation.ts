import type { Base } from "./base.ts";
import { roundMm } from "./clamp.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { cosF, sinF } from "./trig.ts";
import type { Unit } from "./unit.ts";
import { add, scale, type Vector } from "./vector.ts";

type Slot = { w: number; d: number };
type Axes = { forward: Vector; right: Vector };

// req: state.slot-centre
function slotOf(base: Base): Slot {
  return base.shape === "round"
    ? { w: base.diameter, d: base.diameter }
    : { w: base.width, d: base.depth };
}

// req: state.slot-centre
function axesAt(facing: number): Axes {
  const sin = sinF(facing);
  const cos = cosF(facing);
  return { forward: { x: sin, y: cos }, right: { x: cos, y: -sin } };
}

/** P₀ + across·R − back·F: a point `across` mm right of and `back` mm behind `anchor`. */
function offsetFrom(anchor: PlanePoint, axes: Axes, across: number, back: number): PlanePoint {
  return add(add(anchor, scale(axes.right, across)), scale(axes.forward, -back));
}

// req: state.close-order
// req: state.slot-centre
/** The centres of slots 0 to count − 1, rounded to whole mm, with slot 0 at `anchor`. */
export function slotCentres(
  anchor: Point,
  facing: number,
  base: Base,
  files: number,
  count: number,
): Point[] {
  const { w, d } = slotOf(base);
  const axes = axesAt(facing);
  return Array.from({ length: count }, (_, i) => {
    const centre = offsetFrom(anchor, axes, (i % files) * w, Math.floor(i / files) * d);
    return { x: roundMm(centre.x), y: roundMm(centre.y) };
  });
}

/** The unit's stands in `standIds` order, looked up in `stands`. */
export function unitStands(unit: Unit, stands: readonly Stand[]): Stand[] {
  const byId = new Map(stands.map((stand) => [stand.id, stand]));
  return unit.standIds.map((id) => {
    const stand = byId.get(id);
    if (stand === undefined) {
      throw new Error(`Stand ${id} of unit ${unit.id} is not in the list`);
    }
    return stand;
  });
}

// req: state.unit-centre
/** The unit's centre, not rounded: of the block its slots cover, or the mean of its stands. */
export function unitCentre(unit: Unit, stands: readonly Stand[]): PlanePoint {
  const members = unitStands(unit, stands);
  const [first] = members;
  if (first === undefined) {
    throw new Error(`Unit ${unit.id} has no stands`);
  }
  if (unit.formation.type === "skirmish") {
    const sum = members.reduce<PlanePoint>((total, { position }) => add(total, position), {
      x: 0,
      y: 0,
    });
    return scale(sum, 1 / members.length);
  }
  const { w, d } = slotOf(first.base);
  const files = Math.min(unit.formation.files, members.length);
  const ranks = Math.ceil(members.length / unit.formation.files);
  const centre = offsetFrom(
    first.position,
    axesAt(first.facing),
    ((files - 1) * w) / 2,
    ((ranks - 1) * d) / 2,
  );
  return { x: centre.x + 0, y: centre.y + 0 };
}

// req: state.unit-centre
/** The facing of the first stand in `standIds`: for close order, every stand's facing. */
export function unitFacing(unit: Unit, stands: readonly Stand[]): number {
  const [first] = unitStands(unit, stands);
  if (first === undefined) {
    throw new Error(`Unit ${unit.id} has no stands`);
  }
  return first.facing;
}

// req: state.close-order
/** The stands, in slot order, re-seated from slot 0: same facing, each at its slot's centre. */
export function laidOutInCloseOrder(members: readonly Stand[], files: number): Stand[] {
  const [first] = members;
  if (first === undefined) {
    return [];
  }
  const slots = slotCentres(first.position, first.facing, first.base, files, members.length);
  return members.map((stand, i) => ({
    ...stand,
    facing: first.facing,
    position: slots[i] ?? stand.position,
  }));
}

// req: state.close-order
/** The state with every stand of the close-order unit re-seated in its slot, from slot 0. */
export function layoutCloseOrder(state: GameState, unit: Unit): GameState {
  if (unit.formation.type !== "close-order") {
    return state;
  }
  const seated = new Map(
    laidOutInCloseOrder(unitStands(unit, state.stands), unit.formation.files).map((stand) => [
      stand.id,
      stand,
    ]),
  );
  return { ...state, stands: state.stands.map((stand) => seated.get(stand.id) ?? stand) };
}

export type CloseOrderIssue =
  | { code: "mixed-bases" }
  | { code: "formation-mismatch"; standId: EntityId; field: "position" | "facing" };

// req: state.close-order
/** Why the unit's stands, in `standIds` order, break close order; `undefined` if they don't. */
export function checkCloseOrder(
  unit: Unit,
  members: readonly Stand[],
): CloseOrderIssue | undefined {
  const [first] = members;
  if (unit.formation.type !== "close-order" || first === undefined) {
    return undefined;
  }
  if (hasMixedBases(members)) {
    return { code: "mixed-bases" };
  }
  const slots = slotCentres(
    first.position,
    first.facing,
    first.base,
    unit.formation.files,
    members.length,
  );
  for (const [i, stand] of members.entries()) {
    if (stand.facing !== first.facing) {
      return { code: "formation-mismatch", standId: stand.id, field: "facing" };
    }
    const slot = slots[i];
    if (slot === undefined || slot.x !== stand.position.x || slot.y !== stand.position.y) {
      return { code: "formation-mismatch", standId: stand.id, field: "position" };
    }
  }
  return undefined;
}

// req: state.close-order
export function hasMixedBases(members: readonly Stand[]): boolean {
  const [first] = members;
  return first !== undefined && members.some(({ base }) => !sameBase(base, first.base));
}

function sameBase(a: Base, b: Base): boolean {
  const slotA = slotOf(a);
  const slotB = slotOf(b);
  return a.shape === b.shape && slotA.w === slotB.w && slotA.d === slotB.d;
}

// req: state.close-order
/** The close-order unit of two or more stands that holds the stand, if any. */
export function closeOrderUnitHolding(state: GameState, standId: EntityId): Unit | undefined {
  return state.units.find(
    ({ formation, standIds }) =>
      formation.type === "close-order" && standIds.length >= 2 && standIds.includes(standId),
  );
}

// req: state.refill
/**
 * The close-order unit's `standIds` once `removedIds` leave it: survivors keep their slots, then
 * each empty slot, in order, takes the stand in the last occupied slot if that slot is later.
 */
export function refill(unit: Unit, removedIds: ReadonlySet<EntityId>): EntityId[] {
  const slots = unit.standIds.map((id) => (removedIds.has(id) ? undefined : id));
  for (const [i, id] of slots.entries()) {
    const last = slots.findLastIndex((occupant) => occupant !== undefined);
    if (id === undefined && last > i) {
      slots[i] = slots[last];
      slots[last] = undefined;
    }
  }
  return slots.filter((id) => id !== undefined);
}
