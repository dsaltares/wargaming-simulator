import type { GameStore } from "@wargaming/core/game-store.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import { PACKS } from "#/logic/packs/index.ts";
import type { Pack } from "#/logic/packs/pack.ts";
import { useGame } from "./game-store-hooks.ts";

// req: pack.list
export function usePack(store: GameStore): Pack {
  return PACKS[useGame(store, gameOf)];
}

// req: pack.list
export function packOf(store: GameStore): Pack {
  return PACKS[gameOf(store.getState())];
}
