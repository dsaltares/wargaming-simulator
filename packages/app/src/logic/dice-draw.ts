import type { DiceReroll } from "@wargaming/core/commands/dice-reroll.ts";
import type { DiceRoll } from "@wargaming/core/commands/dice-roll.ts";
import {
  type Die,
  type DieKind,
  type Face,
  type RerollWhich,
  type Roll,
  rerollIndices,
} from "@wargaming/core/model/dice.ts";

export type RandomSource = () => number;

const FACE_LIMIT = 4294967292;
const HEADING_LIMIT = 4294965600;

function drawBelow(limit: number, next: RandomSource): number {
  let u = next();
  while (u >= limit) {
    u = next();
  }
  return u;
}

function drawFace(next: RandomSource): Face {
  return 1 + (drawBelow(FACE_LIMIT, next) % 6);
}

function drawDie(kind: DieKind, next: RandomSource): Die {
  const face = drawFace(next);
  if (kind === "scatter") {
    return { kind, face, heading: drawBelow(HEADING_LIMIT, next) % 3600 };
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
