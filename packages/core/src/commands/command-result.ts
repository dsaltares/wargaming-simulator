import type { GameState } from "#/model/game-state.ts";

// req: state.command-errors
export type CommandErrorCode =
  | "stand-not-found"
  | "invalid-position"
  | "invalid-facing"
  | "invalid-base"
  | "duplicate-id"
  | "off-table"
  | "stand-overlap"
  | "invalid-stand-list"
  | "invalid-name"
  | "invalid-formation"
  | "base-misfit"
  | "formation-mismatch"
  | "stand-in-close-order"
  | "unit-not-found"
  | "invalid-unit-list"
  | "invalid-turn"
  | "facings-differ"
  | "no-room"
  | "stand-not-in-unit"
  | "not-close-order"
  | "no-roll"
  | "no-target"
  | "nothing-to-reroll"
  | "reroll-mismatch"
  | "terrain-not-found"
  | "invalid-terrain-list"
  | "not-resizable"
  | "invalid-size"
  | "loose-not-found"
  | "invalid-loose-list"
  | "no-troop"
  | "player-has-units"
  | "player-not-found"
  | "mixed-players"
  | "not-in-reserve"
  | "camp-not-found"
  | "camp-garrisoned";
export type CommandError = { code: CommandErrorCode; message: string };

// req: state.commands
/** Either the new state or an error; on an error the input state is unchanged. */
export type CommandResult = { ok: true; state: GameState } | { ok: false; error: CommandError };

export function commandError(code: CommandErrorCode, message: string): CommandResult {
  return { ok: false, error: { code, message } };
}
