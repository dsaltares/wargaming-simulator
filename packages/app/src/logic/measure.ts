import { type Distance, footprintDistance, pointDistance } from "@wargaming/core/model/distance.ts";
import { type Footprint, footprint } from "@wargaming/core/model/footprint.ts";
import type { GameState, Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Size } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { looseFootprint } from "@wargaming/core/model/loose-tokens.ts";
import { support } from "@wargaming/core/model/support.ts";

export type Tool = "ruler" | "range";

/** A stand or a loose token the pointer is over: a measure end anchors on its footprint. */
export type PieceAnchor =
  { kind: "stand"; standId: EntityId } | { kind: "loose"; tokenId: EntityId };

export type Anchor = { kind: "point"; at: PlanePoint } | PieceAnchor;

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
  | { type: "move"; pointer: PlanePoint; hovered: PieceAnchor | null }
  | { type: "release"; moved: boolean }
  | { type: "escape" }
  | { type: "cancel" }
  /** The game was replaced: measure mode turns off. */
  | { type: "off" }
  /** The game changed: a measurement anchored on a stand or token that is gone is cleared. */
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
      return move(state, event.pointer, event.hovered, game.table);
    case "release":
      return release(state, { moved: event.moved });
    case "escape":
      return clearOrLeave(state);
    case "cancel":
      return state.drag === null ? state : { ...state, drag: null, shown: null };
    case "prune":
      return prune(state, game);
    case "off":
      // req: file.new-game
      return state.tool === null ? state : MEASURE_OFF;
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

// req: measure.ruler, measure.range, measure.clamp, loose.measure
function move(
  state: MeasureState,
  pointer: PlanePoint,
  hovered: PieceAnchor | null,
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
  return { ...state, shown: { tool: "ruler", from, to: rulerEnd(from, to, hovered) } };
}

// req: measure.ruler, loose.measure
/** An end over the piece the ruler started on is the table point under the pointer. */
function rulerEnd(start: Anchor, pointer: PlanePoint, hovered: PieceAnchor | null): Anchor {
  return hovered === null || samePiece(start, hovered) ? { kind: "point", at: pointer } : hovered;
}

/** Whether both anchor on the same stand or the same loose token. */
export function samePiece(a: Anchor | null, b: Anchor | null): boolean {
  if (a?.kind === "stand") {
    return b?.kind === "stand" && a.standId === b.standId;
  }
  return a?.kind === "loose" && b?.kind === "loose" && a.tokenId === b.tokenId;
}

// req: measure.lifetime
function release(state: MeasureState, { moved }: { moved: boolean }): MeasureState {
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
export function clampToTable(table: Size, { x, y }: PlanePoint): PlanePoint {
  const east = table.width / 2;
  const north = table.depth / 2;
  return { x: Math.min(Math.max(x, -east), east), y: Math.min(Math.max(y, -north), north) };
}

// req: measure.lifetime, loose.measure
function prune(state: MeasureState, game: GameState): MeasureState {
  const gone = anchorsOf(state).some((anchor) => resolveAnchor(game, anchor) === undefined);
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

/** A ruler's drawn ends, `from` on its start and `to` on its end, and the distance between them. */
export type RulerEnds = { from: PlanePoint; to: PlanePoint; distance: number };

type Resolved = { kind: "point"; at: PlanePoint } | { kind: "piece"; shape: Footprint };

// req: measure.ruler, loose.measure
/**
 * The ruler's ends against the game state: on a stand or loose token, its footprint's closest
 * point to the other end (state.distance). Null when an anchored piece is gone.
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

// req: loose.measure
function resolveAnchor(game: GameState, anchor: Anchor): Resolved | undefined {
  if (anchor.kind === "point") {
    return anchor;
  }
  const shape = pieceFootprint(game, anchor);
  return shape && { kind: "piece", shape };
}

function pieceFootprint(game: GameState, anchor: PieceAnchor): Footprint | undefined {
  switch (anchor.kind) {
    case "stand": {
      const stand = game.stands.find(({ id }) => id === anchor.standId);
      return stand && footprint(stand);
    }
    case "loose": {
      const token = game.looseTokens?.find(({ id }) => id === anchor.tokenId);
      return token && looseFootprint(token);
    }
  }
}

function closest(a: Resolved, b: Resolved): Distance {
  if (a.kind === "piece") {
    return b.kind === "piece" ? footprintDistance(a.shape, b.shape) : pointDistance(a.shape, b.at);
  }
  if (b.kind === "piece") {
    const { distance, onA, onB } = pointDistance(b.shape, a.at);
    return { distance, onA: onB, onB: onA };
  }
  return { distance: Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y), onA: a.at, onB: b.at };
}

/** How many points the range ring runs through. */
export const RING_POINTS = 256;

/** A range ring's outline, its radius, and the pointer's end, where the label sits. */
export type RangeRing = { points: PlanePoint[]; distance: number; to: PlanePoint };

// req: measure.range, loose.measure
/**
 * Around a stand or loose token, its footprint grown by the distance to `to` (the support point
 * plus r·d for each direction d); from a point, a circle. Null when the anchored piece is gone.
 */
export function resolveRange(game: GameState, start: Anchor, to: PlanePoint): RangeRing | null {
  const from = resolveAnchor(game, start);
  if (from === undefined) {
    return null;
  }
  const distance = radius(from, to);
  const farthest = from.kind === "piece" ? support(from.shape, 0) : () => from.at;
  const points = Array.from({ length: RING_POINTS }, (_, i) => {
    const angle = (2 * Math.PI * i) / RING_POINTS;
    const d = { x: Math.cos(angle), y: Math.sin(angle) };
    const edge = farthest(d);
    return { x: edge.x + distance * d.x, y: edge.y + distance * d.y };
  });
  return { points, distance, to };
}

// req: measure.range
/** The shown ring, live while dragging, resolved against the game; null when none is shown. */
export function shownRange({ shown }: MeasureState, game: GameState): RangeRing | null {
  return shown?.tool === "range" ? resolveRange(game, shown.from, shown.to) : null;
}

/** What the label reads and where it sits: the ruler's midpoint, or the range's pointer end. */
export type MeasureLabelSpot = { distance: number; at: PlanePoint };

// req: measure.ruler, measure.range
/** The shown measurement's label; null when none is shown. */
export function shownLabel(state: MeasureState, game: GameState): MeasureLabelSpot | null {
  const ruler = shownRuler(state, game);
  if (ruler !== null) {
    const { from, to, distance } = ruler;
    return { distance, at: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } };
  }
  const { shown } = state;
  if (shown?.tool !== "range") {
    return null;
  }
  // The label is placed every frame: it needs the radius, not the ring's points.
  const from = resolveAnchor(game, shown.from);
  return from === undefined ? null : { distance: radius(from, shown.to), at: shown.to };
}

function radius(from: Resolved, to: PlanePoint): number {
  return closest(from, { kind: "point", at: to }).distance;
}
