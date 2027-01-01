import type { Command } from "@wargaming/core/commands/command.ts";
import type { Player } from "@wargaming/core/model/players.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import type { Side } from "@wargaming/core/triumph/battle.ts";
import { withSideFactions } from "#/logic/triumph/battle-edges.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";

// req: tgen.save-factions, online.players
/**
 * Saves the factions chosen in the wizard over `shown`, the players it opened on, with one
 * `players.set`, or none when none changed; `imports` come after it.
 */
export function saveFactions(
  store: AppliedStore,
  shown: readonly Player[],
  factions: Partial<Record<Side, Faction>>,
  imports: readonly Command[] = [],
): void {
  const players = withSideFactions(shown, factions);
  store.savePlayers({ shown, players: players === null ? null : { players }, imports });
}
