import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { ScreenPoint, TablePoint } from "./camera-input.ts";
import type { SelectionEvent, StandHit } from "./selection.ts";

/** A left drag on empty table, as plain view state: never part of the game state. */
export type BoxState =
  | { kind: "idle" }
  | {
      kind: "boxing";
      /** The table point under the press: the box's pressed corner follows it on screen. */
      anchor: TablePoint;
      /** The press's screen point. */
      at: ScreenPoint;
      /** The pointer's last screen point inside the view. */
      pointer: ScreenPoint;
      shift: boolean;
      alt: boolean;
      /** Whether the pointer has left the pressed pixel: until then the press is a click. */
      moved: boolean;
    };

export type BoxEvent =
  | { type: "press"; anchor: TablePoint; at: ScreenPoint; shift: boolean; alt: boolean }
  /** `point` is null while the pointer is outside the view. */
  | { type: "move"; point: ScreenPoint | null }
  | { type: "release" }
  | { type: "escape" };

/** A table point's place on screen, or null when it is behind the camera. */
export type Projection = (point: TablePoint) => ScreenPoint | null;

export type ScreenRect = { minX: number; minY: number; maxX: number; maxY: number };

/** The next state and, on a release that moved, the selection change to dispatch. */
export type BoxResult = { state: BoxState; select?: SelectionEvent };

export const IDLE_BOX: BoxState = { kind: "idle" };

// req: select.box, select.box-catch
export function reduceBox(
  state: BoxState,
  event: BoxEvent,
  game: GameState,
  project: Projection,
): BoxResult {
  switch (event.type) {
    case "press": {
      const { anchor, at, shift, alt } = event;
      return { state: { kind: "boxing", anchor, at, pointer: at, shift, alt, moved: false } };
    }
    case "move":
      return { state: moveBox(state, event.point) };
    case "release":
      if (state.kind === "boxing" && state.moved) {
        return { state: IDLE_BOX, select: boxedEvent(state, game, project) };
      }
      return { state: IDLE_BOX };
    case "escape":
      return { state: IDLE_BOX };
  }
}

// req: select.box
export function boxRect(corner: ScreenPoint, pointer: ScreenPoint): ScreenRect {
  return {
    minX: Math.min(corner.x, pointer.x),
    minY: Math.min(corner.y, pointer.y),
    maxX: Math.max(corner.x, pointer.x),
    maxY: Math.max(corner.y, pointer.y),
  };
}

// req: select.box-catch
/** The stands whose centre appears inside the rectangle or on its border, by unit in game order. */
export function caughtStandIds(game: GameState, rect: ScreenRect, project: Projection): StandHit[] {
  const centres = new Map(game.stands.map((stand) => [stand.id, stand.position]));
  return game.units.flatMap((unit) =>
    unit.standIds
      .filter((standId) => {
        const centre = centres.get(standId);
        const seen = centre === undefined ? null : project(centre);
        return seen !== null && inside(rect, seen);
      })
      .map((standId) => ({ standId, unitId: unit.id })),
  );
}

// req: select.box-catch
/** What a release of the box would select now: used for both the preview and the release. */
export function boxedEvent(
  state: Extract<BoxState, { kind: "boxing" }>,
  game: GameState,
  project: Projection,
): Extract<SelectionEvent, { type: "boxed" }> {
  const corner = project(state.anchor) ?? state.at;
  const hits = caughtStandIds(game, boxRect(corner, state.pointer), project);
  return { type: "boxed", hits, shift: state.shift, alt: state.alt };
}

// req: select.box
function moveBox(state: BoxState, point: ScreenPoint | null): BoxState {
  if (state.kind === "idle" || point === null) {
    return state;
  }
  const moved = state.moved || point.x !== state.at.x || point.y !== state.at.y;
  return { ...state, pointer: point, moved };
}

function inside(rect: ScreenRect, point: ScreenPoint): boolean {
  return (
    rect.minX <= point.x && point.x <= rect.maxX && rect.minY <= point.y && point.y <= rect.maxY
  );
}
