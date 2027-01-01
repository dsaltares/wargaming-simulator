import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";

export type CommandListener = (command: Command) => void;

/** The game store as the view needs it: core's store, plus the commands it applies. */
export type AppliedStore = GameStore & {
  /** Calls `listener` with every command the store applies. Returns the unsubscribe function. */
  onApplied(listener: CommandListener): () => void;
  /** Whether the game can be changed now; always at a solo table. */
  canChange(): boolean;
};
