import type { Command } from "./commands/command.ts";
import type { CommandResult } from "./commands/command-result.ts";
import * as standMove from "./commands/stand-move.ts";
import type { GameState } from "./model/game-state.ts";

// req: state.commands
/**
 * Applies a command to a state. Pure: it never modifies `state`, returns new objects that share
 * unchanged parts, and never generates IDs or randomness, so every peer computes the same result.
 */
export function applyCommand(state: GameState, command: Command): CommandResult {
  switch (command.type) {
    case "stand.move":
      return standMove.apply(state, command.args);
  }
}
