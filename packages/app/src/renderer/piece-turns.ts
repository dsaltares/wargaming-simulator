import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Scene } from "three";
import { NOTHING_HELD } from "#/logic/changed-entities.ts";
import {
  IDLE_PIECE_TURN,
  type PieceTurnState,
  pieceHandlePose,
  reducePieceTurn,
  turnedPiece,
} from "#/logic/terrain-turn.ts";
import { namedObjects } from "./named-objects.ts";
import type { TurnSubject } from "./rotate-controller.ts";
import { TERRAIN_HIGHLIGHT_PREFIX } from "./terrain/terrain-highlight.tsx";
import { TERRAIN_PREFIX } from "./terrain/terrain-layer.tsx";
import type { TerrainStore } from "./terrain-store.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

export type PieceTurnsOptions = {
  scene: Scene;
  terrain: TerrainStore;
  /** Whether pieces are being dragged: the handle is hidden meanwhile. */
  dragging: () => boolean;
};

const NO_TURN = { pieceId: null, by: 0 } as const;

type Turned = { pieceId: EntityId | null; by: number };

// req: terrain-turn.handle
// The piece's group and outline hold table coordinates: turning them about the piece's position
// by the change in facing is the preview.
function turnDrawn(scene: Scene, game: GameState, { pieceId, by }: Turned): boolean {
  const piece = game.terrain.find(({ id }) => id === pieceId);
  if (piece === undefined) {
    return false;
  }
  const angle = facingToRotationY(by);
  const [x, , z] = toThree(piece.position);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const objects = namedObjects(scene);
  let changed = false;
  for (const prefix of [TERRAIN_PREFIX, TERRAIN_HIGHLIGHT_PREFIX]) {
    const object = objects.get(`${prefix}${piece.id}`);
    if (object !== undefined && object.rotation.y !== angle) {
      object.rotation.set(0, angle, 0);
      object.position.set(x - (x * cos + z * sin), 0, z - (-x * sin + z * cos));
      changed = true;
    }
  }
  return changed;
}

// req: terrain-turn.handle, terrain-mode.exclusive
/** The only selected terrain piece, turned as `rotate.drag` turns a stand. */
export function pieceTurns({ scene, terrain, dragging }: PieceTurnsOptions) {
  let drawn: Turned = NO_TURN;
  const shown = () => {
    const { mode, drawing } = terrain.getState();
    return mode && drawing === null && !dragging();
  };
  const piece = (game: GameState) =>
    shown() ? turnedPiece(terrain.getState().selection, game) : null;
  const drawAt = (game: GameState, next: Turned) => {
    const reset = drawn.pieceId !== null && drawn.pieceId !== next.pieceId;
    const changed = reset && turnDrawn(scene, game, { pieceId: drawn.pieceId, by: 0 });
    drawn = next;
    return turnDrawn(scene, game, next) || changed;
  };
  const subject: TurnSubject<PieceTurnState> = {
    idle: IDLE_PIECE_TURN,
    start(game) {
      const turned = piece(game);
      return turned === null
        ? IDLE_PIECE_TURN
        : reducePieceTurn(IDLE_PIECE_TURN, { type: "press", pieceId: turned.id }, game).state;
    },
    move: (state, point, shift, game) =>
      reducePieceTurn(state, { type: "move", point, shift }, game).state,
    end: (state, how, game) => reducePieceTurn(state, { type: how }, game),
    handle(state, game) {
      const turned = piece(game);
      return turned === null ? [] : [pieceHandlePose(state, turned)];
    },
    draw(state, game) {
      const turned =
        state.kind === "idle"
          ? NO_TURN
          : { pieceId: state.pieceId, by: state.facing - state.start };
      return drawAt(game, turned);
    },
    restore: (_turning, game) => {
      drawAt(game, NO_TURN);
    },
    // req: online.interrupt
    held: (state) => (state.kind === "turning" ? { terrain: [state.pieceId] } : NOTHING_HELD),
  };
  return subject;
}
