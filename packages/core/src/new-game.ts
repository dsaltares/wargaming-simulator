import { nanoid } from "nanoid";
import type { GameState } from "./model/game-state.ts";
import type { EntityId } from "./model/ids.ts";

export type NewGameOptions = {
  /** Generates entity IDs. Defaults to nanoid (21 URL-safe characters); tests pass a fixed one. */
  newId?: () => EntityId;
};

// req: state.initial
/** A 6 × 4 ft table (1829 × 1219 mm) with one 25 mm square stand at the centre, facing north. */
export function createNewGame({ newId = () => nanoid() }: NewGameOptions = {}): GameState {
  return {
    table: { width: 1829, depth: 1219 },
    stands: [
      {
        id: newId(), // req: state.ids
        base: { shape: "rect", width: 25, depth: 25 },
        position: { x: 0, y: 0 },
        facing: 0,
      },
    ],
  };
}
