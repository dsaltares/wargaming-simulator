import type { Command } from "./commands/command.ts";
import type { CommandResult } from "./commands/command-result.ts";
import * as standAdd from "./commands/stand-add.ts";
import * as standMove from "./commands/stand-move.ts";
import * as standRotate from "./commands/stand-rotate.ts";
import * as standsMove from "./commands/stands-move.ts";
import * as standsRemove from "./commands/stands-remove.ts";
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
    case "stand.rotate":
      return standRotate.apply(state, command.args);
    case "stand.add":
      return standAdd.apply(state, command.args);
    case "stands.move":
      return standsMove.apply(state, command.args);
    case "stands.remove":
      return standsRemove.apply(state, command.args);
  }
}
