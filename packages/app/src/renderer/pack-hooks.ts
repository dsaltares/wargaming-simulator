import type { GameStore } from "@wargaming/core/game-store.ts";
import { gameOf } from "@wargaming/core/model/game-id.ts";
import { useSyncExternalStore } from "react";
import { PACKS } from "#/logic/packs/index.ts";
import type { Pack } from "#/logic/packs/pack.ts";

// req: pack.list
export function usePack(store: GameStore): Pack {
  return PACKS[useSyncExternalStore(store.subscribe, () => gameOf(store.getState()))];
}

// req: pack.list
export function packOf(store: GameStore): Pack {
  return PACKS[gameOf(store.getState())];
}
