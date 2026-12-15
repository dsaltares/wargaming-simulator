import type { GameState, Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

export type Tool = "ruler" | "range";

export type Anchor = { kind: "point"; at: PlanePoint } | { kind: "stand"; standId: EntityId };

export type Measurement =
  | { tool: "ruler"; from: Anchor; to: Anchor }
  /** The radius runs from `from` to `to`; the label sits at `to`. */
  | { tool: "range"; from: Anchor; to: PlanePoint };

/** Measuring is view state, like the camera and the selection: it never dispatches a command. */
export type MeasureState = {
  /** null: measure mode is off. */
  tool: Tool | null;
  /** A measuring drag in progress. */
  drag: { start: Anchor } | null;
  shown: Measurement | null;
};

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type MeasureEvent =
  | { type: "toggle"; tool: Tool }
  /** `anchor` null: the press was off the table, so nothing starts. */
  | { type: "press"; anchor: Anchor | null }
  | { type: "move"; pointer: PlanePoint; hoveredStand: EntityId | null }
  | { type: "release"; moved: boolean }
  | { type: "escape" }
  | { type: "cancel" };

export const MEASURE_OFF: MeasureState = { tool: null, drag: null, shown: null };

/** The next measure state; the same object when nothing changed. */
export function reduceMeasure(
  state: MeasureState,
  event: MeasureEvent,
  game: GameState,
): MeasureState {
  switch (event.type) {
    case "toggle":
      return toggle(state, event.tool);
    case "press":
      return press(state, event.anchor);
    case "move":
      return move(state, event.pointer, event.hoveredStand, game.table);
    case "release":
      return release(state, event.moved);
    case "escape":
      return clearOrLeave(state);
    case "cancel":
      return state.drag === null ? state : { ...state, drag: null, shown: null };
  }
}

// req: measure.mode
function toggle(state: MeasureState, tool: Tool): MeasureState {
  return { tool: state.tool === tool ? null : tool, drag: null, shown: null };
}

// req: measure.clamp
function press(state: MeasureState, anchor: Anchor | null): MeasureState {
  if (state.tool === null || state.drag !== null || anchor === null) {
    return state;
  }
  return { ...state, drag: { start: anchor } };
}

// req: measure.ruler, measure.range, measure.clamp
function move(
  state: MeasureState,
  pointer: PlanePoint,
  hoveredStand: EntityId | null,
  table: Table,
): MeasureState {
  if (state.tool === null || state.drag === null) {
    return state;
  }
  const from = state.drag.start;
  const to = clampToTable(table, pointer);
  if (state.tool === "range") {
    return { ...state, shown: { tool: "range", from, to } };
  }
  const end: Anchor =
    hoveredStand === null ? { kind: "point", at: to } : { kind: "stand", standId: hoveredStand };
  return { ...state, shown: { tool: "ruler", from, to: end } };
}

// req: measure.lifetime
function release(state: MeasureState, moved: boolean): MeasureState {
  if (!moved) {
    return state.drag === null && state.shown === null
      ? state
      : { ...state, drag: null, shown: null };
  }
  return state.drag === null ? state : { ...state, drag: null };
}

// req: measure.lifetime
function clearOrLeave(state: MeasureState): MeasureState {
  if (state.drag !== null || state.shown !== null) {
    return { ...state, drag: null, shown: null };
  }
  return state.tool === null ? state : MEASURE_OFF;
}

// req: measure.clamp
/** The point clamped per axis to the table's edges. */
export function clampToTable(table: Table, { x, y }: PlanePoint): PlanePoint {
  const east = table.width / 2;
  const north = table.depth / 2;
  return { x: Math.min(Math.max(x, -east), east), y: Math.min(Math.max(y, -north), north) };
}
