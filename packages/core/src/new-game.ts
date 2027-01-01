import { nanoid } from "nanoid";
import type { Deployment } from "./model/deployment.ts";
import { GAME_CATALOGUE, type GameId } from "./model/game-id.ts";
import type { GameState, Table } from "./model/game-state.ts";
import type { EntityId } from "./model/ids.ts";
import { MAP_GROUPS, SIZE_PRESETS, withIds } from "./table-setup.ts";

export type NewGameOptions = {
  /** Generates entity IDs. Defaults to nanoid (21 URL-safe characters); tests pass a fixed one. */
  newId?: () => EntityId;
};

// req: state.initial
/**
 * A 6 × 4 ft table (1829 × 1219 mm) with one 25 mm square stand at the centre on the Grass mat, facing north, alone
 * in the skirmish unit "Unit 1".
 */
export function createNewGame({ newId = () => nanoid() }: NewGameOptions = {}): GameState {
  const standId = newId(); // req: state.ids
  return {
    table: { width: 1829, depth: 1219, mat: "grass" },
    terrain: [], // req: terrain.default
    stands: [
      {
        id: standId,
        base: { shape: "rect", width: 25, depth: 25 },
        position: { x: 0, y: 0 },
        facing: 0,
      },
    ],
    units: [
      {
        id: newId(),
        name: "Unit 1",
        formation: { type: "skirmish", chain: 25, spread: 229 },
        standIds: [standId],
      },
    ],
    rolls: [], // req: dice.state
  };
}

export type EmptyGameOptions = {
  game: GameId;
  table: Table;
  deployment?: Deployment;
};

// req: pack.state
export function createEmptyGame({ game, table, deployment }: EmptyGameOptions): GameState {
  return {
    table,
    terrain: [],
    stands: [],
    units: [],
    rolls: [],
    ...(deployment === undefined ? {} : { deployment }),
    ...(game === "generic" ? {} : { game }),
  };
}

// req: pack.new-game
export function newGameFor(game: GameId, newId: () => EntityId): GameState {
  const { newGame } = GAME_CATALOGUE[game];
  if (newGame.type === "sandbox") {
    return createNewGame({ newId });
  }
  const size = SIZE_PRESETS.find(({ id }) => id === newGame.size);
  const map = MAP_GROUPS.flatMap(({ maps }) => maps).find(({ id }) => id === newGame.map);
  if (size === undefined || map === undefined) {
    throw new Error(`Game ${game} names an unknown size or map`);
  }
  const table = { width: size.width, depth: size.depth, mat: "grass" as const };
  const deployment = withIds(map.layout(table), newId);
  return createEmptyGame({ game, table, deployment });
}
