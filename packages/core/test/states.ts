import type { CommandResult } from "../src/commands/command-result.ts";
import type { Base } from "../src/model/base.ts";
import type { GameState, Stand } from "../src/model/game-state.ts";

export function standAt(id: string, base: Base, x: number, y = 0, facing = 0): Stand {
  return { id, base, position: { x, y }, facing };
}

/** A 6 × 4 ft table holding only the given stands. */
export function tableWith(...stands: Stand[]): GameState {
  return { table: { width: 1829, depth: 1219 }, stands };
}

/** The state a successful command produced; fails the test on an error. */
export function okState(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error.code}`);
  }
  return result.state;
}
