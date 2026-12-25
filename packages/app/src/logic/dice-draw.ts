import type { DiceReroll } from "@wargaming/core/commands/dice-reroll.ts";
import type { DiceRoll } from "@wargaming/core/commands/dice-roll.ts";
import { itemAt } from "@wargaming/core/lists.ts";
import {
  type Die,
  type DieKind,
  type Face,
  type RerollWhich,
  type Roll,
  rerollIndices,
} from "@wargaming/core/model/dice.ts";

export type RandomSource = () => number;

const SOURCE_RANGE = 2 ** 32;

// req: dice.draw
/** A whole number from 0 to count - 1, redrawing the source's values that would bias it. */
export function drawInteger(count: number, next: RandomSource): number {
  const limit = SOURCE_RANGE - (SOURCE_RANGE % count);
  let u = next();
  while (u >= limit) {
    u = next();
  }
  return u % count;
}

export function drawItem<T>(items: readonly T[], next: RandomSource): T {
  return itemAt(items, drawInteger(items.length, next));
}

function drawFace(next: RandomSource): Face {
  return 1 + drawInteger(6, next);
}

function drawDie(kind: DieKind, next: RandomSource): Die {
  const face = drawFace(next);
  if (kind === "scatter") {
    return { kind, face, heading: drawInteger(3600, next) };
  }
  return { kind, face };
}

// req: dice.draw
export function drawRoll(
  dice: readonly DieKind[],
  target: Roll["target"],
  next: RandomSource,
): DiceRoll["args"] {
  const drawn = dice.map((kind) => drawDie(kind, next));
  return { dice: drawn, target, seed: next() };
}

// req: dice.draw
export function drawReroll(roll: Roll, which: RerollWhich, next: RandomSource): DiceReroll["args"] {
  const faces = rerollIndices(roll, which).map(() => drawFace(next));
  return { which, faces, seed: next() };
}
