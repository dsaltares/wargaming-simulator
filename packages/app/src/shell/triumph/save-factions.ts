import type { GameStore } from "@wargaming/core/game-store.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import type { Side } from "@wargaming/core/triumph/battle.ts";
import { withSideFactions } from "#/logic/triumph/battle-edges.ts";

// req: tgen.save-factions
/** Applies one `players.set` with the factions chosen in the wizard, or none when none changed. */
export function saveFactions(store: GameStore, factions: Partial<Record<Side, Faction>>): void {
  const players = withSideFactions(playersOf(store.getState()), factions);
  if (players !== null) {
    store.dispatch({ type: "players.set", args: { players } });
  }
}
