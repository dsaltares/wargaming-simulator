import type { Command } from "@wargaming/core/commands/command.ts";
import type { Die, Roll } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";

/** The dice a roll or reroll throws, and its seed. */
export type Throw = { seed: number; indices: readonly number[] };

/** The latest roll shown, and how many rolls there are: what a tumble lands on. */
export type LatestRoll = { count: number; roll: Roll | undefined };

export function latestRoll({ rolls }: GameState): LatestRoll {
  return { count: rolls.length, roll: rolls.at(-1) };
}

function sameDie(a: Die, b: Die | undefined): boolean {
  if (b === undefined || a.kind !== b.kind || a.face !== b.face) {
    return false;
  }
  return a.kind !== "scatter" || (b.kind === "scatter" && a.heading === b.heading);
}

function sameDice(a: readonly Die[], b: readonly Die[]): boolean {
  return a.length === b.length && a.every((die, i) => sameDie(die, b[i]));
}

function sameIndices(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((index, i) => index === b[i]);
}

function sameRoll(a: Roll, b: Roll): boolean {
  const { reroll: p } = a;
  const { reroll: q } = b;
  const sameReroll =
    p === null || q === null ? p === q : p.which === q.which && sameIndices(p.indices, q.indices);
  return a.target === b.target && sameReroll && sameDice(a.dice, b.dice);
}

// req: dice.tumble
// req: online.dice
/**
 * Whether the dice still show what a tumble lands on: any other change to the game keeps it, and
 * an undo, a load, a catch-up or a roll taken back ends it.
 */
export function isSameLatestRoll(a: LatestRoll, b: LatestRoll): boolean {
  if (a.count !== b.count || a.roll === undefined || b.roll === undefined) {
    return a.count === b.count && a.roll === b.roll;
  }
  return a.roll === b.roll || sameRoll(a.roll, b.roll);
}

/** The seed of a roll or reroll whose result is `roll`; null for any other command. */
function seedShownBy(command: Command, roll: Roll): number | null {
  if (command.type === "dice.roll") {
    const { dice, target, seed } = command.args;
    const shown = roll.reroll === null && roll.target === target && sameDice(roll.dice, dice);
    return shown ? seed : null;
  }
  if (command.type === "dice.reroll") {
    const { which, faces, seed } = command.args;
    const indices = roll.reroll?.which === which ? roll.reroll.indices : [];
    const shown =
      indices.length > 0 &&
      sameIndices(
        indices.map((i) => roll.dice[i]?.face ?? 0),
        faces,
      );
    return shown ? seed : null;
  }
  return null;
}

// req: dice.tumble
// req: online.dice
/**
 * The dice a `dice.roll` or `dice.reroll` throws, once applied to `state`; null for any other
 * command, or for a roll that another one shown on top of it hides.
 */
export function throwOf(command: Command, state: GameState): Throw | null {
  const roll = state.rolls.at(-1);
  const seed = roll === undefined ? null : seedShownBy(command, roll);
  if (roll === undefined || seed === null) {
    return null;
  }
  return { seed, indices: roll.reroll?.indices ?? roll.dice.map((_, i) => i) };
}
