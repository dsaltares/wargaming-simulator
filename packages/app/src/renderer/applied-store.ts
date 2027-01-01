import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { ChangedEntities } from "#/logic/changed-entities.ts";
import type { PlayersSave } from "#/logic/players-form.ts";

export type CommandListener = (command: Command) => void;

/** The game store as the view needs it: core's store, plus the commands it applies. */
export type AppliedStore = GameStore & {
  /** Calls `listener` with every command the store applies. Returns the unsubscribe function. */
  onApplied(listener: CommandListener): () => void;
  /**
   * Calls `listener` with what each of another player's steps changed, when it changed something;
   * never at a solo table. Returns the unsubscribe function.
   */
  onOthersChanged(listener: (changed: ChangedEntities) => void): () => void;
  /** Whether the game can be changed now; always at a solo table. */
  canChange(): boolean;
  /**
   * Applies a save of the players; at a shared table nothing of it when the game's players are no
   * longer the ones shown, or when the server refuses its `players.set`.
   */
  savePlayers(save: PlayersSave): void;
};
