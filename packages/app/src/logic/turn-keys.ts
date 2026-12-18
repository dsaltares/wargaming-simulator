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

// req: rotate.keys, terrain-turn.keys
/** The facing a Q or E press turns `from` to, or null for any other key. */
export function keyedFacing(key: TurnKey, from: number): number | null {
  const direction = TURN_DIRECTIONS.get(key.code);
  if (direction === undefined) {
    return null;
  }
  return (from + direction * (key.shift ? FINE_STEP : STEP) + FULL_TURN) % FULL_TURN;
}

// req: rotate.keys, rotate.block-keys
/** The `unit.rotate`, `units.turn` or `stand.rotate` a Q or E press applies to the target, or null. */
export function turnForKey(key: TurnKey, target: TurnTarget, state: GameState): Command | null {
  const from = target.kind === "none" ? undefined : targetFacing(state, target);
  const facing = from === undefined ? null : keyedFacing(key, from);
  return facing === null || from === undefined || target.kind === "none"
    ? null
    : rotateCommand(target, from, facing);
}
