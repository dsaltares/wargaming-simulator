import type { GameState } from "@wargaming/core/model/game-state.ts";
import { MAX_NAME_LENGTH } from "./unit-form.ts";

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

// req: unit.ungroup-action
/** "<name> 1" to "<name> count", each with `name` cut to fit 40 characters and trimmed. */
export function ungroupNames(name: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const suffix = ` ${i + 1}`;
    return `${name.slice(0, MAX_NAME_LENGTH - suffix.length).trim()}${suffix}`;
  });
}
