import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { rotateCommand, targetFacing } from "./rotate.ts";
import type { TurnTarget } from "./selection.ts";

const FULL_TURN = 3600;
const STEP = 150;
const FINE_STEP = 10;

// req: rotate.keys
/** Clockwise sign of the turn for a physical key position (`KeyboardEvent.code`). */
const TURN_DIRECTIONS: ReadonlyMap<string, number> = new Map([
  ["KeyQ", -1],
  ["KeyE", 1],
]);

export type TurnKey = { code: string; shift: boolean };

// req: rotate.keys
/** The `unit.rotate` or `stand.rotate` a Q or E press applies to the turn target, or null. */
export function turnForKey(key: TurnKey, target: TurnTarget, state: GameState): Command | null {
  const direction = TURN_DIRECTIONS.get(key.code);
  const from = target.kind === "none" ? undefined : targetFacing(state, target);
  if (direction === undefined || target.kind === "none" || from === undefined) {
    return null;
  }
  const step = direction * (key.shift ? FINE_STEP : STEP);
  const facing = (from + step + FULL_TURN) % FULL_TURN;
  return rotateCommand(target, facing);
}
