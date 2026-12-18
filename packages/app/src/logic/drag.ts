import type { Command } from "@wargaming/core/commands/command.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import { findSnap, type Snap } from "@wargaming/core/model/contact.ts";
import { closeOrderUnitHolding, unitFacing } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { moveGroup, straightOffset, turnedAndMoved } from "@wargaming/core/model/placement.ts";
import { cosF, sinF } from "@wargaming/core/model/trig.ts";
import {
  reduceSelection,
  type Selection,
  type SelectionEvent,
  selectedStandIds,
  unitHolding,
} from "./selection.ts";

/** A drag of the selection, as plain view state: never part of the game state. */
export type DragState =
  | { kind: "idle" }
  | {
      kind: "dragging";
      /** The dragged group: the grabbed stand first, then the rest of the selection. */
      standIds: readonly EntityId[];
      /** The grabbed table point minus the grabbed stand's centre, in mm. */
      offset: PlanePoint;
      /** The grabbed stand's centre when the drag started. */
      start: Point;
      /** The facing of the line a straight (Shift) drag keeps to, fixed at the press. */
      axis: number;
      /** How far the group is drawn from where it started: what the move command would give. */
      delta: Point;
      /** The press that started the drag, given to the selection once the group moves. */
      grab: Extract<SelectionEvent, { type: "grabbed" }>;
      /** Whether the selection has taken the group yet. */
      selected: boolean;
      /** The selection once the grab has taken the group: it names what the command moves. */
      grabbed: Selection;
      /** Whether several dragged stands include one held in close order, so nothing may move. */
      held: boolean;
      /** Set when the only dragged stand is held in close order: it may swap with `targetId`. */
      swap?: Swap;
      /** Set while a unit drag is drawn snapped into contact: it replaces `delta`. */
      snap?: Snap;
    };

/** The regiment a lone dragged stand belongs to, and the stand of it under the pointer. */
export type Swap = { unitId: EntityId; targetId?: EntityId };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type DragEvent =
  | { type: "press"; standId: EntityId; point: PlanePoint; shift: boolean; alt: boolean }
  | {
      type: "move";
      point: PlanePoint;
      shift: boolean;
      /** Whether the drag may snap into contact: the toggle is on and neither Ctrl nor Meta held. */
      snap: boolean;
      hoverStandId?: EntityId | null;
    }
  | { type: "release" }
  | { type: "cancel" };

/** The next state, the command to dispatch on a release, and the selection change to apply. */
export type DragResult = { state: DragState; command?: Command; select?: SelectionEvent };

export const IDLE_DRAG: DragState = { kind: "idle" };

const NO_DELTA: Point = { x: 0, y: 0 };

/** Decides the next drag state and, on a release that moved the group, the command to dispatch. */
export function reduceDrag(
  state: DragState,
  event: DragEvent,
  game: GameState,
  selection: Selection,
): DragResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startDrag(event, game, selection) : state };
    case "move":
      return moveDrag(state, event, game);
    case "release":
      return releaseDrag(state);
    case "cancel":
      // req: drag.cancel
      return { state: IDLE_DRAG };
  }
}

export type DrawnStand = { position: Point; facing: number };

// req: snap.contact
/**
 * Where to draw a stand: if it is in the dragged group, moved by the drag's delta or, while
 * snapped, placed by the same turn and move the command applies.
 */
export function drawnStand(state: DragState, stand: Stand, game: GameState): DrawnStand {
  const { position, facing } = stand;
  if (state.kind !== "dragging" || !state.standIds.includes(stand.id)) {
    return { position, facing };
  }
  if (state.snap === undefined || state.grabbed.kind !== "units") {
    return { position: { x: position.x + state.delta.x, y: position.y + state.delta.y }, facing };
  }
  const { turn, about, by } = state.snap;
  const placed = turnedAndMoved(game, state.grabbed.ids, { about, by: turn }, by).find(
    ({ id }) => id === stand.id,
  );
  return placed === undefined
    ? { position, facing }
    : { position: placed.position, facing: placed.facing };
}

// req: drag.move
function startDrag(
  event: Extract<DragEvent, { type: "press" }>,
  game: GameState,
  selection: Selection,
): DragState {
  const { standId, point, shift, alt } = event;
  const stand = findStand(game, standId);
  const unit = unitHolding(game, standId);
  if (stand === undefined || unit === undefined) {
    return IDLE_DRAG;
  }
  const grab = { type: "grabbed", hit: { standId, unitId: unit.id }, shift, alt } as const;
  const grabbed = reduceSelection(selection, grab);
  const group = selectedStandIds(grabbed, game).filter((id) => id !== standId);
  const standIds = [standId, ...group];
  const { position } = stand;
  const held = grabbed.kind === "stands" && standIds.some((id) => heldInCloseOrder(game, id));
  // req: drag.swap
  const regiment = closeOrderUnitHolding(game, standId);
  const swap = held && standIds.length === 1 && regiment !== undefined;
  return {
    kind: "dragging",
    standIds,
    offset: { x: point.x - position.x, y: point.y - position.y },
    start: position,
    // req: drag.straight
    axis: grabbed.kind === "units" ? unitFacing(unit, game.stands) : stand.facing,
    delta: NO_DELTA,
    grab,
    selected: false,
    grabbed,
    held: held && !swap,
    ...(swap ? { swap: { unitId: regiment.id } } : {}),
  };
}

// req: drag.clamp, drag.contact
// The same moveGroup as the move commands, so the preview is exactly where they put the group.
function moveDrag(
  state: DragState,
  { point, shift, snap, hoverStandId }: Extract<DragEvent, { type: "move" }>,
  game: GameState,
): DragResult {
  if (state.kind === "idle") {
    return { state };
  }
  if (!state.standIds.every((id) => findStand(game, id) !== undefined)) {
    return { state: IDLE_DRAG };
  }
  const target = {
    x: roundMm(point.x - state.offset.x - state.start.x),
    y: roundMm(point.y - state.offset.y - state.start.y),
  };
  const { snap: _, ...unsnapped } = state;
  const next = { ...unsnapped, ...nextDelta(state, { target, shift, snap, hoverStandId }, game) };
  // req: drag.move, drag.alt
  // A press that hasn't moved the pointer yet may still be a click, which selects by itself.
  if (state.selected || isZero(target)) {
    return { state: next };
  }
  return { state: { ...next, selected: true }, select: state.grab };
}

type Dragging = Extract<DragState, { kind: "dragging" }>;

type Pointing = {
  target: Point;
  shift: boolean;
  snap: boolean;
  hoverStandId: EntityId | null | undefined;
};

// req: drag.alt, drag.swap, drag.straight, snap.contact
// A swapping stand is drawn under the pointer, unclamped, with no contact search and no Shift.
function nextDelta(
  state: Dragging,
  { target, shift, snap, hoverStandId }: Pointing,
  game: GameState,
): Pick<Dragging, "delta" | "swap" | "snap"> {
  if (state.swap !== undefined) {
    return { delta: target, swap: swapAt(state.swap, game, hoverStandId) };
  }
  if (state.held) {
    return { delta: NO_DELTA };
  }
  const line = shift ? lineFacing(state.axis, target) : undefined;
  const by = line === undefined ? target : straightOffset(game, state.standIds, target, line);
  const delta = moveGroup(game, state.standIds, by);
  const snapped = snap ? snapOf(state, delta, line, game) : null;
  return snapped === null ? { delta } : { delta, snap: snapped };
}

const SIDEWAYS_MARGIN = 0.1;

// req: drag.sideways
/** The facing of a Shift drag's line: across `axis` when the target is clearly off to the side. */
function lineFacing(axis: number, target: Point): number {
  const along = target.x * sinF(axis) + target.y * cosF(axis);
  const across = target.x * cosF(axis) - target.y * sinF(axis);
  return Math.abs(across) - Math.abs(along) > SIDEWAYS_MARGIN ? (axis + 900) % 3600 : axis;
}

// req: snap.contact, snap.skip, snap.straight
/** The snap of a unit drag, only along the Shift line if any: never of Alt-dragged stands. */
function snapOf(
  state: Dragging,
  delta: Point,
  line: number | undefined,
  game: GameState,
): Snap | null {
  if (state.grabbed.kind !== "units") {
    return null;
  }
  return findSnap(game, state.grabbed.ids, delta, line === undefined ? {} : { axis: line });
}

// req: drag.swap
function swapAt(swap: Swap, game: GameState, hoverStandId: EntityId | null | undefined): Swap {
  const unit = game.units.find(({ id }) => id === swap.unitId);
  const inUnit =
    hoverStandId !== undefined && hoverStandId !== null && unit?.standIds.includes(hoverStandId);
  return inUnit ? { unitId: swap.unitId, targetId: hoverStandId } : { unitId: swap.unitId };
}

// req: drag.move, drag.swap
// req: drag.cancel
function releaseDrag(state: DragState): DragResult {
  if (state.kind === "idle") {
    return { state: IDLE_DRAG };
  }
  if (state.swap !== undefined) {
    return { state: IDLE_DRAG, ...swapCommand(state.standIds[0], state.swap) };
  }
  if (!moved(state)) {
    return { state: IDLE_DRAG };
  }
  return { state: IDLE_DRAG, command: moveCommand(state) };
}

// req: drag.swap
function swapCommand(standId: EntityId | undefined, swap: Swap): { command?: Command } {
  const { unitId, targetId } = swap;
  if (standId === undefined || targetId === undefined || targetId === standId) {
    return {};
  }
  return { command: { type: "unit.swap", args: { unitId, a: standId, b: targetId } } };
}

// req: drag.move, drag.alt
function moveCommand(state: Dragging): Command {
  const { grabbed, standIds, start, delta } = state;
  if (grabbed.kind === "units") {
    return unitsMove(grabbed.ids, delta, state.snap);
  }
  const [standId] = standIds;
  if (standId !== undefined && standIds.length === 1) {
    return {
      type: "stand.move",
      args: { standId, to: { x: start.x + delta.x, y: start.y + delta.y } },
    };
  }
  return { type: "stands.move", args: { standIds: [...standIds], by: delta } };
}

// req: snap.release
function unitsMove(unitIds: readonly EntityId[], delta: Point, snap: Snap | undefined): Command {
  if (snap === undefined) {
    return { type: "units.move", args: { unitIds: [...unitIds], by: delta } };
  }
  const { by, turn, about } = snap;
  const turned = turn === 0 ? {} : { turn: { about, by: turn } };
  return { type: "units.move", args: { unitIds: [...unitIds], by, ...turned } };
}

function findStand(game: GameState, standId: EntityId): Stand | undefined {
  return game.stands.find(({ id }) => id === standId);
}

function heldInCloseOrder(game: GameState, standId: EntityId): boolean {
  return closeOrderUnitHolding(game, standId) !== undefined;
}

// req: snap.release
// Judged by what the command would do: a group dragged back to its start may be drawn snapped
// away from it, or already touching with nothing to apply. A click never applies a snap.
function moved({ delta, snap, selected }: Dragging): boolean {
  if (snap === undefined || !selected) {
    return !isZero(delta);
  }
  return !isZero(snap.by) || snap.turn !== 0;
}

function isZero({ x, y }: Point): boolean {
  return x === 0 && y === 0;
}
