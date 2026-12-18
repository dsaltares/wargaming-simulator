import type { Command } from "@wargaming/core/commands/command.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { clampTableOffset } from "@wargaming/core/model/table-offset.ts";
import { reduceSelection, type Selection, type SelectionEvent } from "./selection.ts";

type Grabbed = Extract<SelectionEvent, { type: "grabbed" }>;

/** A drag of the selected loose tokens, as plain view state: never part of the game state. */
export type LooseDragState =
  | { kind: "idle" }
  | {
      kind: "dragging";
      /** The dragged tokens: the selection once the pressed token is in it, in its order. */
      tokenIds: readonly EntityId[];
      /** The table point pressed, in mm. */
      grab: PlanePoint;
      /** How far the tokens are drawn from where they started: what `loose.move` would give. */
      offset: Point;
      /** The selection event the drag applies at its first move, until it has. */
      pending: Grabbed | null;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type LooseDragEvent =
  | { type: "press"; looseId: EntityId; point: PlanePoint; shift: boolean }
  | { type: "move"; point: PlanePoint }
  | { type: "release" }
  | { type: "cancel" };

/** The next state, the command to dispatch on a release, and the selection event to apply. */
export type LooseDragResult = {
  state: LooseDragState;
  command?: Command;
  select?: Grabbed;
};

export const IDLE_LOOSE_DRAG: LooseDragState = { kind: "idle" };

const NO_OFFSET: Point = { x: 0, y: 0 };

// req: loose.drag
/** Decides the next drag state and, on a release that moved the tokens, the command to dispatch. */
export function reduceLooseDrag(
  state: LooseDragState,
  event: LooseDragEvent,
  game: GameState,
  selection: Selection,
): LooseDragResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startDrag(event, game, selection) : state };
    case "move":
      return moveDrag(state, event.point, game);
    case "release":
      return releaseDrag(state);
    case "cancel":
      return { state: IDLE_LOOSE_DRAG };
  }
}

// req: loose.drag
/** Where each dragged token is drawn: its position moved by the drag's offset. */
export function previewedTokens(state: LooseDragState, game: GameState): LooseToken[] {
  if (state.kind === "idle") {
    return [];
  }
  const { x, y } = state.offset;
  return draggedTokens(state.tokenIds, game).map((token) => ({
    ...token,
    position: { x: token.position.x + x, y: token.position.y + y },
  }));
}

function draggedTokens(tokenIds: readonly EntityId[], game: GameState): LooseToken[] {
  const listed = new Set(tokenIds);
  return (game.looseTokens ?? []).filter(({ id }) => listed.has(id));
}

// req: loose.drag
// An unselected token becomes the only selected one or, with Shift, is added to them.
function startDrag(
  { looseId, point, shift }: Extract<LooseDragEvent, { type: "press" }>,
  game: GameState,
  selection: Selection,
): LooseDragState {
  const present = new Set((game.looseTokens ?? []).map(({ id }) => id));
  if (!present.has(looseId)) {
    return IDLE_LOOSE_DRAG;
  }
  const grab: Grabbed = { type: "grabbed", hit: { looseId }, shift, alt: false };
  const grabbed = reduceSelection(selection, grab);
  return {
    kind: "dragging",
    tokenIds: grabbed.ids.filter((id) => present.has(id)),
    grab: point,
    offset: NO_OFFSET,
    pending: grabbed === selection ? null : grab,
  };
}

// req: loose.drag
// The same clamp as `loose.move`, so the preview is exactly where the command puts the tokens.
function moveDrag(state: LooseDragState, point: PlanePoint, game: GameState): LooseDragResult {
  if (state.kind === "idle") {
    return { state };
  }
  const tokens = draggedTokens(state.tokenIds, game);
  if (tokens.length !== state.tokenIds.length) {
    return { state: IDLE_LOOSE_DRAG };
  }
  const target = { x: roundMm(point.x - state.grab.x), y: roundMm(point.y - state.grab.y) };
  const offset = clampTableOffset(
    game.table,
    tokens.map(({ position }) => position),
    target,
  );
  const next = { ...state, offset };
  // A press that hasn't moved the pointer yet may still be a click, which selects by itself.
  if (state.pending === null || isZero(target)) {
    return { state: next };
  }
  return { state: { ...next, pending: null }, select: state.pending };
}

// req: loose.drag
function releaseDrag(state: LooseDragState): LooseDragResult {
  if (state.kind === "idle" || isZero(state.offset)) {
    return { state: IDLE_LOOSE_DRAG };
  }
  return {
    state: IDLE_LOOSE_DRAG,
    command: { type: "loose.move", args: { tokenIds: [...state.tokenIds], by: state.offset } },
  };
}

function isZero({ x, y }: Point): boolean {
  return x === 0 && y === 0;
}
