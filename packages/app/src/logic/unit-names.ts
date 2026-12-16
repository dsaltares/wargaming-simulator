import type { GameState } from "@wargaming/core/model/game-state.ts";

// req: unit.default-name
/** "Unit N" with the smallest N from 1 up that no unit in the game is named. */
export function defaultUnitName(state: GameState): string {
  const taken = new Set(state.units.map(({ name }) => name));
  let n = 1;
  while (taken.has(`Unit ${n}`)) {
    n += 1;
  }
  return `Unit ${n}`;
}
