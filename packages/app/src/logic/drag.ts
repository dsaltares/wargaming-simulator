import type { Command } from "@wargaming/core/commands/command.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import { closeOrderUnitHolding } from "@wargaming/core/model/formation.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { moveGroup } from "@wargaming/core/model/placement.ts";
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
      /** How far the group is drawn from where it started: what the move command would give. */
      delta: Point;
      /** The press that started the drag, given to the selection once the group moves. */
      grab: Extract<SelectionEvent, { type: "grabbed" }>;
      /** Whether the selection has taken the group yet. */
      selected: boolean;
      /** The selection once the grab has taken the group: it names what the command moves. */
      grabbed: Selection;
      /** Whether a dragged stand is held in close order, so nothing may move. */
      held: boolean;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type DragEvent =
  | { type: "press"; standId: EntityId; point: PlanePoint; shift: boolean; alt: boolean }
  | { type: "move"; point: PlanePoint }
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
      return moveDrag(state, event.point, game);
    case "release":
      return releaseDrag(state);
    case "cancel":
      // req: drag.cancel
      return { state: IDLE_DRAG };
  }
}

/** Where to draw a stand: moved by the drag's delta if it is in the dragged group. */
export function drawnPosition(state: DragState, stand: Stand): Point {
  if (state.kind !== "dragging" || !state.standIds.includes(stand.id)) {
    return stand.position;
  }
  return { x: stand.position.x + state.delta.x, y: stand.position.y + state.delta.y };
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
  return {
    kind: "dragging",
    standIds,
    offset: { x: point.x - position.x, y: point.y - position.y },
    start: position,
    delta: NO_DELTA,
    grab,
    selected: false,
    grabbed,
    held: grabbed.kind === "stands" && standIds.some((id) => heldInCloseOrder(game, id)),
  };
}

// req: drag.clamp, drag.contact
// The same moveGroup as the move commands, so the preview is exactly where they put the group.
function moveDrag(state: DragState, point: PlanePoint, game: GameState): DragResult {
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
  // req: drag.alt
  const delta = state.held ? NO_DELTA : moveGroup(game, state.standIds, target);
  const next = { ...state, delta };
  // req: drag.move, drag.alt
  // A press that hasn't moved the pointer yet may still be a click, which selects by itself.
  if (state.selected || isZero(target)) {
    return { state: next };
  }
  return { state: { ...next, selected: true }, select: state.grab };
}

// req: drag.move
// req: drag.cancel
function releaseDrag(state: DragState): DragResult {
  if (state.kind === "idle" || isZero(state.delta)) {
    return { state: IDLE_DRAG };
  }
  return { state: IDLE_DRAG, command: moveCommand(state) };
}

// req: drag.move, drag.alt
function moveCommand(state: Extract<DragState, { kind: "dragging" }>): Command {
  const { grabbed, standIds, start, delta } = state;
  if (grabbed.kind === "units") {
    return { type: "units.move", args: { unitIds: [...grabbed.ids], by: delta } };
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

function findStand(game: GameState, standId: EntityId): Stand | undefined {
  return game.stands.find(({ id }) => id === standId);
}

function heldInCloseOrder(game: GameState, standId: EntityId): boolean {
  return closeOrderUnitHolding(game, standId) !== undefined;
}

function isZero({ x, y }: Point): boolean {
  return x === 0 && y === 0;
}
