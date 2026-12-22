import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { createEmptyGame, createNewGame } from "@wargaming/core/new-game.ts";
import { MAP_GROUPS, SIZE_PRESETS, withIds } from "#/logic/table-setup.ts";
import type { Pack } from "./pack.ts";

// req: pack.new-game
export function newGameFor(pack: Pack, newId: () => EntityId): GameState {
  const { newGame } = pack;
  if (newGame.type === "sandbox") {
    return createNewGame({ newId });
  }
  const size = SIZE_PRESETS.find(({ id }) => id === newGame.size);
  const map = MAP_GROUPS.flatMap(({ maps }) => maps).find(({ id }) => id === newGame.map);
  if (size === undefined || map === undefined) {
    throw new Error(`Pack ${pack.id} names an unknown size or map`);
  }
  const table = { width: size.width, depth: size.depth, mat: "grass" as const };
  const deployment = withIds(map.layout(table), newId);
  return createEmptyGame({ game: pack.id, table, deployment });
}
