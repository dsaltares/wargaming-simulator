import {
  DICE,
  type Die,
  type DieKind,
  DieKindSchema,
  type Roll,
} from "@wargaming/core/model/dice.ts";

const SEPARATOR = " · ";
const VALUED: readonly DieKind[] = DieKindSchema.options.filter(
  (kind) => DICE[kind].value(1) !== undefined,
);

export type FaceCount = { label: string; count: number };
export type FaceCountRow = { kind: DieKind; counts: FaceCount[] };

function ofKind(roll: Roll, kind: DieKind): Die[] {
  return roll.dice.filter((die) => die.kind === kind);
}

function kindCounts(roll: Roll): string {
  return DieKindSchema.options
    .map((kind) => ({ kind, count: ofKind(roll, kind).length }))
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) => `${count} ${DICE[kind].name}`)
    .join(", ");
}

function successes(roll: Roll): string | null {
  const d6s = ofKind(roll, "d6");
  if (roll.target === null || d6s.length === 0) {
    return null;
  }
  const target = roll.target;
  const count = d6s.filter((die) => die.face >= target).length;
  return `${target}+: ${count} ${count === 1 ? "success" : "successes"}`;
}

function total(roll: Roll): string | null {
  const totalled = roll.dice.filter((die) => VALUED.includes(die.kind));
  if (totalled.length === 0) {
    return null;
  }
  const sum = totalled.reduce((acc, die) => acc + (DICE[die.kind].value(die.face) ?? 0), 0);
  return `total ${sum}`;
}

function wholeDegrees(heading: number): number {
  return Math.round(heading / 10) % 360;
}

function dieReading(die: Die): string | null {
  const label = DICE[die.kind].labels[die.face - 1];
  if (die.kind === "artillery") {
    return `Artillery ${label}`;
  }
  if (die.kind === "scatter") {
    const hit = label === "Hit!" ? "Hit! " : "";
    return `Scatter ${hit}${wholeDegrees(die.heading)}°`;
  }
  return null;
}

// req: dice.summary
export function rollSummary(roll: Roll): string {
  const readings = roll.dice.map(dieReading);
  return [kindCounts(roll), successes(roll), total(roll), ...readings]
    .filter((part): part is string => part !== null)
    .join(SEPARATOR);
}

// req: dice.log
export function logLine(roll: Roll, n: number): string {
  const label =
    roll.reroll === null ? "Roll" : `Reroll ${roll.reroll.which} (${roll.reroll.indices.length})`;
  return `${n}. ${label}: ${rollSummary(roll)}`;
}

// req: dice.result
export function faceCounts(roll: Roll): FaceCountRow[] {
  return VALUED.flatMap((kind) => {
    const dice = ofKind(roll, kind);
    const values = DICE[kind].value(6) ?? 0;
    if (dice.length === 0) {
      return [];
    }
    const counts = Array.from({ length: values }, (_, i) => ({
      label: `${i + 1}s`,
      count: dice.filter((die) => DICE[kind].value(die.face) === i + 1).length,
    }));
    return [{ kind, counts }];
  });
}
