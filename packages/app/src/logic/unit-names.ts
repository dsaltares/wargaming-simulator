import type { GameState } from "@wargaming/core/model/game-state.ts";

// req: unit.default-name
export function defaultUnitName(state: GameState): string {
  const taken = new Set(state.units.map(({ name }) => name));
  let n = 1;
  while (taken.has(`Unit ${n}`)) {
    n += 1;
  }
  return `Unit ${n}`;
}
