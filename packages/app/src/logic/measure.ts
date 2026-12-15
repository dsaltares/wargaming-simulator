import { type Distance, standDistance, standToPoint } from "@wargaming/core/model/distance.ts";
import type { GameState, Stand, Table } from "@wargaming/core/model/game-state.ts";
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
  | { type: "cancel" }
  /** The game changed: a measurement anchored on a stand that is gone is cleared. */
  | { type: "prune" };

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
    case "prune":
      return prune(state, game);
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
  return { ...state, shown: { tool: "ruler", from, to: rulerEnd(from, to, hoveredStand) } };
}

// req: measure.ruler
/** An end over the stand the ruler started on is the table point under the pointer. */
function rulerEnd(start: Anchor, pointer: PlanePoint, hoveredStand: EntityId | null): Anchor {
  const sameStand = start.kind === "stand" && start.standId === hoveredStand;
  return hoveredStand === null || sameStand
    ? { kind: "point", at: pointer }
    : { kind: "stand", standId: hoveredStand };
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

// req: measure.lifetime
function prune(state: MeasureState, game: GameState): MeasureState {
  const gone = anchorsOf(state).some(
    (anchor) => anchor.kind === "stand" && findStand(game, anchor.standId) === undefined,
  );
  return gone ? { ...state, drag: null, shown: null } : state;
}

function anchorsOf({ drag, shown }: MeasureState): Anchor[] {
  const anchors = drag === null ? [] : [drag.start];
  if (shown !== null) {
    anchors.push(shown.from);
  }
  if (shown?.tool === "ruler") {
    anchors.push(shown.to);
  }
  return anchors;
}

function findStand(game: GameState, standId: EntityId): Stand | undefined {
  return game.stands.find(({ id }) => id === standId);
}

/** A ruler's drawn ends, `from` on its start and `to` on its end, and the distance between them. */
export type RulerEnds = { from: PlanePoint; to: PlanePoint; distance: number };

type Resolved = { kind: "point"; at: PlanePoint } | { kind: "stand"; stand: Stand };

// req: measure.ruler
/**
 * The ruler's ends against the game state: on a stand, its footprint's closest point to the other
 * end (state.distance). Null when an anchored stand is gone.
 */
export function resolveRuler(game: GameState, start: Anchor, end: Anchor): RulerEnds | null {
  const from = resolveAnchor(game, start);
  const to = resolveAnchor(game, end);
  if (from === undefined || to === undefined) {
    return null;
  }
  const { distance, onA, onB } = closest(from, to);
  return { from: onA, to: onB, distance };
}

// req: measure.ruler
/** The shown ruler, live while dragging, resolved against the game; null when none is shown. */
export function shownRuler({ shown }: MeasureState, game: GameState): RulerEnds | null {
  return shown?.tool === "ruler" ? resolveRuler(game, shown.from, shown.to) : null;
}

function resolveAnchor(game: GameState, anchor: Anchor): Resolved | undefined {
  if (anchor.kind === "point") {
    return anchor;
  }
  const stand = findStand(game, anchor.standId);
  return stand === undefined ? undefined : { kind: "stand", stand };
}

function closest(a: Resolved, b: Resolved): Distance {
  if (a.kind === "stand") {
    return b.kind === "stand" ? standDistance(a.stand, b.stand) : standToPoint(a.stand, b.at);
  }
  if (b.kind === "stand") {
    const { distance, onA, onB } = standToPoint(b.stand, a.at);
    return { distance, onA: onB, onB: onA };
  }
  return { distance: Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y), onA: a.at, onB: b.at };
}
