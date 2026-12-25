import { itemAt } from "#/lists.ts";
import type { Base } from "./base.ts";
import { roundPosition } from "./clamp.ts";
import type { GameState, Stand } from "./game-state.ts";
import type { PlanePoint, Point } from "./geometry.ts";
import type { EntityId } from "./ids.ts";
import { cosF, sinF } from "./trig.ts";
import type { Unit } from "./unit.ts";
import { add, scale, type Vector } from "./vector.ts";

export type Slot = { w: number; d: number };
export type Span = { files: number; ranks: number };
export type Axes = { forward: Vector; right: Vector };
/** A block's front-left slot and its centre's offset from slot 0's centre, in slots. */
type Block = { slot: number; span: Span; across: number; back: number };

// req: state.slot-size
export function footprintOf(base: Base): Slot {
  return base.shape === "round"
    ? { w: base.diameter, d: base.diameter }
    : { w: base.width, d: base.depth };
}

// req: state.slot-size
/** The most common footprint among the stands' bases; a tie goes to the first stand's. */
export function slotSize(members: readonly { base: Base }[]): Slot {
  const counts = new Map<string, { slot: Slot; count: number }>();
  for (const { base } of members) {
    const slot = footprintOf(base);
    const key = `${slot.w}x${slot.d}`;
    const entry = counts.get(key) ?? { slot, count: 0 };
    counts.set(key, { slot, count: entry.count + 1 });
  }
  let best: { slot: Slot; count: number } | undefined;
  for (const entry of counts.values()) {
    if (best === undefined || entry.count > best.count) {
      best = entry;
    }
  }
  if (best === undefined) {
    throw new Error("A unit with no stands has no slot size");
  }
  return best.slot;
}

// req: state.slot-span
function slotsAlong(size: number, slot: number): number | undefined {
  if (size <= slot) {
    return 1;
  }
  return size % slot === 0 ? size / slot : undefined;
}

// req: state.slot-span
/** The slots the base takes, files across and ranks deep; `undefined` if it doesn't fit. */
export function slotSpan(base: Base, slot: Slot): Span | undefined {
  const { w, d } = footprintOf(base);
  const files = slotsAlong(w, slot.w);
  const ranks = slotsAlong(d, slot.d);
  return files === undefined || ranks === undefined ? undefined : { files, ranks };
}

// req: state.packing
/** Each span's front-left slot: the first block, by slot number, within `files` and free. */
export function packBlocks(spans: readonly Span[], files: number): number[] {
  const taken = new Set<number>();
  return spans.map((span) => {
    const slot = firstFreeBlock(span, files, taken);
    for (const index of blockSlots(slot, span, files)) {
      taken.add(index);
    }
    return slot;
  });
}

function firstFreeBlock(span: Span, files: number, taken: ReadonlySet<number>): number {
  if (span.files > files) {
    throw new Error(`A block ${span.files} files wide does not fit in ${files} files`);
  }
  for (let slot = 0; ; slot++) {
    const fitsAcross = (slot % files) + span.files <= files;
    if (fitsAcross && blockSlots(slot, span, files).every((index) => !taken.has(index))) {
      return slot;
    }
  }
}

function blockSlots(slot: number, span: Span, files: number): number[] {
  return Array.from({ length: span.files * span.ranks }, (_, k) => {
    return slot + Math.floor(k / span.files) * files + (k % span.files);
  });
}

// req: state.packing
// req: state.slot-centre
function packedBlocks(members: readonly Stand[], files: number): { slot: Slot; blocks: Block[] } {
  const slot = slotSize(members);
  const spans = members.map(({ base, id }) => {
    const span = slotSpan(base, slot);
    if (span === undefined) {
      throw new Error(`Stand ${id}'s base does not fit a ${slot.w} × ${slot.d} mm slot`);
    }
    return span;
  });
  const blocks = packBlocks(spans, files).map((front, i): Block => {
    const span = spans[i] ?? { files: 1, ranks: 1 };
    return {
      slot: front,
      span,
      across: (front % files) + (span.files - 1) / 2,
      back: Math.floor(front / files) + (span.ranks - 1) / 2,
    };
  });
  return { slot, blocks };
}

// req: state.slot-centre
export function axesAt(facing: number): Axes {
  const sin = sinF(facing);
  const cos = cosF(facing);
  return { forward: { x: sin, y: cos }, right: { x: cos, y: -sin } };
}

/** P₀ + across·R − back·F: a point `across` mm right of and `back` mm behind `anchor`. */
function offsetFrom(anchor: PlanePoint, axes: Axes, across: number, back: number): PlanePoint {
  return add(add(anchor, scale(axes.right, across)), scale(axes.forward, -back));
}

// req: state.slot-centre
/** P₀, slot 0's centre, unrounded: the first stand's centre less its block's offset. */
function slotZero(firstCentre: PlanePoint, axes: Axes, slot: Slot, first: Block): PlanePoint {
  return offsetFrom(firstCentre, axes, -first.across * slot.w, -first.back * slot.d);
}

// req: state.close-order
// req: state.packing
// req: state.slot-centre
/** Every stand's centre, rounded to 0.1 mm, with the first stand's centre at `firstCentre`. */
export function closeOrderLayout(
  firstCentre: Point,
  facing: number,
  members: readonly Stand[],
  files: number,
): Point[] {
  if (members.length === 0) {
    return [];
  }
  const { slot, blocks } = packedBlocks(members, files);
  const axes = axesAt(facing);
  const origin = slotZero(firstCentre, axes, slot, itemAt(blocks, 0));
  return blocks.map(({ across, back }) => {
    const centre = offsetFrom(origin, axes, across * slot.w, back * slot.d);
    return { x: roundPosition(centre.x), y: roundPosition(centre.y) };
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
  const { files } = unit.formation;
  const { slot, blocks } = packedBlocks(members, files);
  const axes = axesAt(first.facing);
  const origin = slotZero(first.position, axes, slot, itemAt(blocks, 0));
  const covered = coveredSpan(blocks, files);
  const centre = offsetFrom(
    origin,
    axes,
    ((covered.files - 1) * slot.w) / 2,
    ((covered.ranks - 1) * slot.d) / 2,
  );
  return { x: centre.x + 0, y: centre.y + 0 };
}

// req: state.unit-centre
/** The files and ranks of the rectangle, from slot 0, that covers every block. */
function coveredSpan(blocks: readonly Block[], files: number): Span {
  return {
    files: Math.max(...blocks.map(({ slot, span }) => (slot % files) + span.files)),
    ranks: Math.max(...blocks.map(({ slot, span }) => Math.floor(slot / files) + span.ranks)),
  };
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
  return relayFromSlot0(members, members, files);
}

// req: state.relayout
/**
 * `newOrder` laid out in close order with slot 0's centre where it was for `previousMembers`:
 * the new first stand at its block's centre from that point, rounded, the rest from it.
 */
export function relayFromSlot0(
  previousMembers: readonly Stand[],
  newOrder: readonly Stand[],
  files: number,
): Stand[] {
  const [previousFirst] = previousMembers;
  if (previousFirst === undefined || newOrder.length === 0) {
    return [...newOrder];
  }
  const { facing } = previousFirst;
  const axes = axesAt(facing);
  const before = packedBlocks(previousMembers, files);
  const origin = slotZero(previousFirst.position, axes, before.slot, itemAt(before.blocks, 0));
  return laidOutFromSlotZero(origin, facing, newOrder, files);
}

// req: state.reform
// req: state.relayout
/**
 * The stands turned to `facing` and laid out in close order in `files`, with P₀ where the
 * block's centre (`state.unit-centre`) is `centre`.
 */
export function closeOrderLayoutAbout(
  centre: PlanePoint,
  facing: number,
  members: readonly Stand[],
  files: number,
): Stand[] {
  const turned = members.map((stand) => ({ ...stand, facing }));
  if (turned.length === 0) {
    return turned;
  }
  const { slot, blocks } = packedBlocks(turned, files);
  const covered = coveredSpan(blocks, files);
  const origin = offsetFrom(
    centre,
    axesAt(facing),
    -((covered.files - 1) * slot.w) / 2,
    -((covered.ranks - 1) * slot.d) / 2,
  );
  return laidOutFromSlotZero(origin, facing, turned, files);
}

// req: state.relayout
/** The stands laid out from P₀ `origin`: the first at its block's centre, rounded, the rest from it. */
function laidOutFromSlotZero(
  origin: PlanePoint,
  facing: number,
  members: readonly Stand[],
  files: number,
): Stand[] {
  const axes = axesAt(facing);
  const { slot, blocks } = packedBlocks(members, files);
  const first = itemAt(blocks, 0);
  const centre = offsetFrom(origin, axes, first.across * slot.w, first.back * slot.d);
  const firstCentre = { x: roundPosition(centre.x), y: roundPosition(centre.y) };
  const slots = closeOrderLayout(firstCentre, facing, members, files);
  return members.map((stand, i) => ({ ...stand, facing, position: itemAt(slots, i) }));
}

export type CloseOrderIssue =
  | { code: "base-misfit" }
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
  const { files } = unit.formation;
  if (closeOrderMisfit(members, files)) {
    return { code: "base-misfit" };
  }
  const slots = closeOrderLayout(first.position, first.facing, members, files);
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

// req: state.slot-span
/**
 * Whether a stand's base doesn't fit the unit's slots; with `files`, also whether a base takes
 * more files than that.
 */
export function closeOrderMisfit(members: readonly Stand[], files?: number): boolean {
  if (members.length === 0) {
    return false;
  }
  const slot = slotSize(members);
  return members.some(({ base }) => {
    const span = slotSpan(base, slot);
    return span === undefined || (files !== undefined && span.files > files);
  });
}

// req: state.close-order
/** The close-order unit of two or more stands that holds the stand, if any. */
export function closeOrderUnitHolding(state: GameState, standId: EntityId): Unit | undefined {
  return state.units.find(
    ({ formation, standIds }) =>
      formation.type === "close-order" && standIds.length >= 2 && standIds.includes(standId),
  );
}

type Seat = { id: EntityId; slot: number; single: boolean };

// req: state.refill
/**
 * The close-order unit's `standIds` once `removedIds` leave it: survivors keep their packed
 * slots, then each empty slot, in order, takes the one-slot stand in the last slot held by a
 * one-slot stand if that slot is later. Larger blocks never move. Ordered by front-left slot.
 */
export function refill(
  members: readonly Stand[],
  files: number,
  removedIds: ReadonlySet<EntityId>,
): EntityId[] {
  const { seats, taken } = survivingSeats(members, files, removedIds);
  for (let slot = 0; ; slot++) {
    const last = lastSingle(seats);
    if (last === undefined || last.slot <= slot) {
      break;
    }
    if (!taken.has(slot)) {
      taken.delete(last.slot);
      taken.add(slot);
      last.slot = slot;
    }
  }
  return seats.toSorted((p, q) => p.slot - q.slot).map(({ id }) => id);
}

function survivingSeats(
  members: readonly Stand[],
  files: number,
  removedIds: ReadonlySet<EntityId>,
): { seats: Seat[]; taken: Set<number> } {
  const { blocks } = packedBlocks(members, files);
  const seats: Seat[] = [];
  const taken = new Set<number>();
  for (const [i, { id }] of members.entries()) {
    const { slot, span } = itemAt(blocks, i);
    if (!removedIds.has(id)) {
      seats.push({ id, slot, single: span.files * span.ranks === 1 });
      for (const index of blockSlots(slot, span, files)) {
        taken.add(index);
      }
    }
  }
  return { seats, taken };
}

function lastSingle(seats: readonly Seat[]): Seat | undefined {
  return seats
    .filter(({ single }) => single)
    .reduce<Seat | undefined>(
      (last, seat) => (last && last.slot > seat.slot ? last : seat),
      undefined,
    );
}
