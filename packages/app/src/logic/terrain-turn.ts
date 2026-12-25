import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import {
  type TerrainFootprint,
  terrainFootprint,
} from "@wargaming/core/model/terrain-footprint.ts";
import { add, dot, scale, sub, type Vector } from "@wargaming/core/model/vector.ts";
import { bearing, facingDirection, HANDLE_REACH, type HandlePose } from "./rotate.ts";
import type { TerrainSelection } from "./terrain-selection.ts";
import { keyedFacing, type TurnKey } from "./turn-keys.ts";

/** A turn of one piece with the rotate handle, as plain view state: never part of the game state. */
export type PieceTurnState =
  | { kind: "idle" }
  | {
      kind: "turning";
      pieceId: EntityId;
      /** The piece's facing when the turn started. */
      start: number;
      /** The facing the piece is drawn at: what `terrain.rotate` would give. */
      facing: number;
    };

/** Input-edge events, with points already cast onto the table plane (z = 0), in mm. */
export type PieceTurnEvent =
  | { type: "press"; pieceId: EntityId }
  | { type: "move"; point: PlanePoint; shift: boolean }
  | { type: "release" }
  | { type: "cancel" };

export type PieceTurnResult = { state: PieceTurnState; command?: Command };

export const IDLE_PIECE_TURN: PieceTurnState = { kind: "idle" };

// req: terrain-turn.handle, terrain-turn.keys
/** The piece the handle and Q/E turn: the only selected one, or null. */
export function turnedPiece(selection: TerrainSelection, game: GameState): TerrainPiece | null {
  const [id] = selection;
  if (id === undefined || selection.length !== 1) {
    return null;
  }
  return findPiece(game, id) ?? null;
}

// req: terrain-turn.handle
/**
 * On the line from the piece's position along its drawn facing, 15 mm beyond its footprint's
 * farthest point in that direction.
 */
export function pieceHandlePose(state: PieceTurnState, piece: TerrainPiece): HandlePose {
  const turning = state.kind === "turning" && state.pieceId === piece.id;
  const facing = turning ? state.facing : piece.facing;
  const along = facingDirection(facing);
  const front = reach(terrainFootprint({ ...piece, facing }), piece.position, along);
  return { centre: add(piece.position, scale(along, front + HANDLE_REACH)), facing };
}

// req: terrain-turn.handle
/** Decides the next turn state and, on a release that turned the piece, the command to dispatch. */
export function reducePieceTurn(
  state: PieceTurnState,
  event: PieceTurnEvent,
  game: GameState,
): PieceTurnResult {
  switch (event.type) {
    case "press":
      return { state: state.kind === "idle" ? startTurn(event.pieceId, game) : state };
    case "move":
      return { state: moveTurn(state, event, game) };
    case "release":
      return releaseTurn(state);
    case "cancel":
      return { state: IDLE_PIECE_TURN };
  }
}

// req: terrain-turn.keys
/** The `terrain.rotate` a Q or E press applies to the piece, or null for any other key. */
export function pieceTurnForKey(key: TurnKey, piece: TerrainPiece | null): Command | null {
  const facing = piece === null ? null : keyedFacing(key, piece.facing);
  return facing === null || piece === null ? null : rotatePiece(piece.id, facing);
}

// req: terrain-turn.handle
/** How far the footprint reaches from `centre` along the unit vector `along`. */
function reach(footprint: TerrainFootprint, centre: PlanePoint, along: Vector): number {
  const points = footprint.kind === "polygon" ? footprint.points : footprint.line;
  const slack = footprint.kind === "polygon" ? 0 : footprint.halfWidth;
  return Math.max(...points.map((point) => dot(sub(point, centre), along))) + slack;
}

function startTurn(pieceId: EntityId, game: GameState): PieceTurnState {
  const piece = findPiece(game, pieceId);
  return piece === undefined
    ? IDLE_PIECE_TURN
    : { kind: "turning", pieceId, start: piece.facing, facing: piece.facing };
}

// req: terrain-turn.handle
function moveTurn(
  state: PieceTurnState,
  event: Extract<PieceTurnEvent, { type: "move" }>,
  game: GameState,
): PieceTurnState {
  if (state.kind === "idle") {
    return state;
  }
  const piece = findPiece(game, state.pieceId);
  if (piece === undefined) {
    return IDLE_PIECE_TURN;
  }
  return { ...state, facing: bearing(piece.position, event.point, { shift: event.shift }) };
}

// req: terrain-turn.handle
function releaseTurn(state: PieceTurnState): PieceTurnResult {
  if (state.kind === "idle" || state.facing === state.start) {
    return { state: IDLE_PIECE_TURN };
  }
  return { state: IDLE_PIECE_TURN, command: rotatePiece(state.pieceId, state.facing) };
}

function rotatePiece(terrainId: EntityId, facing: number): Command {
  return { type: "terrain.rotate", args: { terrainId, facing } };
}

function findPiece(game: GameState, id: EntityId): TerrainPiece | undefined {
  return game.terrain.find((piece) => piece.id === id);
}
