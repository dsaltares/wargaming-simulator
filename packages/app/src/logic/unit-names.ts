import type { GameState } from "@wargaming/core/model/game-state.ts";
import { MAX_NAME_LENGTH } from "./formation-form.ts";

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
  return Array.from({ length: count }, (_, i) => numberedName(name, i + 1));
}

// req: clip.names
/**
 * `name` if `taken` lacks it; else "<base> N", the base being `name` without a final space and
 * number, with N the smallest from 2 up that is free once the base is cut to fit 40 characters.
 */
export function pastedName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) {
    return name;
  }
  const base = name.replace(/ \d+$/, "");
  let n = 2;
  while (taken.has(numberedName(base, n))) {
    n += 1;
  }
  return numberedName(base, n);
}

/** "<base> n", with `base` cut at its end, then trimmed, to fit 40 characters. */
function numberedName(base: string, n: number): string {
  const suffix = ` ${n}`;
  return `${base.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
}
