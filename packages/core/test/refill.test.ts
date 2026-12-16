import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { refill } from "#/model/formation.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import {
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt as stand,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const [S1, S2, S3, S4, S5, S6, S7] = REGIMENT_STAND_IDS as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const [A, B, C, D, E] = ["A", "B", "C", "D", "E"].map((letter) => letter.repeat(21)) as [
  string,
  string,
  string,
  string,
  string,
];
const UNIT = "UUUUUUUUUUUUUUUUUUUUU";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };

function remove(...standIds: string[]): Command {
  return { type: "stands.remove", args: { standIds } };
}

/** Two files of 25 × 25 mm stands `A` to `E` facing 0, `A` at (0, 0). */
function fiveInTwoFiles() {
  const unit = unitOf(UNIT, [A, B, C, D, E], { type: "close-order", files: 2 });
  const stands = [
    stand(A, SQUARE, 0, 0),
    stand(B, SQUARE, 25, 0),
    stand(C, SQUARE, 0, -25),
    stand(D, SQUARE, 25, -25),
    stand(E, SQUARE, 0, -50),
  ];
  return tableWithUnits({ unit, stands });
}

function positionsOf(state: ReturnType<typeof regimentOfSeven>, ids: readonly string[]) {
  return ids.map((id) => state.stands.find((s) => s.id === id)?.position);
}

describe("close-order refill", () => {
  it("[state.refill#order] fills gaps front to back: E, B, D at (0, 0), (25, 0), (0, -25)", () => {
    const s0 = fiveInTwoFiles();
    const [unit] = s0.units;
    if (unit === undefined) {
      throw new Error("no unit");
    }

    expect(refill(unit, new Set([A, C]))).toEqual([E, B, D]);

    const s1 = okState(applyCommand(s0, remove(A, C)));

    expect(s1.units[0]?.standIds).toEqual([E, B, D]);
    expect(positionsOf(s1, [E, B, D])).toEqual([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 0, y: -25 },
    ]);
  });

  it("leaves the stand IDs as they are when nothing leaves", () => {
    const [unit] = fiveInTwoFiles().units;
    if (unit === undefined) {
      throw new Error("no unit");
    }

    expect(refill(unit, new Set())).toEqual([A, B, C, D, E]);
  });

  it("[state.remove-stands#refill] S7 fills S2's slot at (25, 0); the rest stay put", () => {
    const s0 = regimentOfSeven();

    const s1 = okState(applyCommand(s0, remove(S2)));

    expect(s1.units[0]?.standIds).toEqual([S1, S7, S3, S4, S5, S6]);
    expect(positionsOf(s1, [S7])).toEqual([{ x: 25, y: 0 }]);
    expect(positionsOf(s1, [S1, S3, S4, S5, S6])).toEqual(positionsOf(s0, [S1, S3, S4, S5, S6]));
  });

  it("[state.remove-stands#refill-front-left] S7 takes S1's slot at (0, 0)", () => {
    const s1 = okState(applyCommand(regimentOfSeven(), remove(S1)));

    expect(s1.units[0]?.standIds).toEqual([S7, S2, S3, S4, S5, S6]);
    expect(positionsOf(s1, [S7])).toEqual([{ x: 0, y: 0 }]);
  });

  it("[state.remove-stands#refill-rear] S6 moves into S5's slot at (25, -25)", () => {
    const s1 = okState(applyCommand(regimentOfSeven(), remove(S5, S7)));

    expect(s1.units[0]?.standIds).toEqual([S1, S2, S3, S4, S6]);
    expect(positionsOf(s1, [S6])).toEqual([{ x: 25, y: -25 }]);
  });

  it("keeps a turned block's front-left corner and facing when slot 0 is lost", () => {
    const unit = unitOf(UNIT, [A, B, C], { type: "close-order", files: 2 });
    const stands = [
      stand(A, SQUARE, 100, 100, 900),
      stand(B, SQUARE, 100, 75, 900),
      stand(C, SQUARE, 75, 100, 900),
    ];

    const s1 = okState(applyCommand(tableWithUnits({ unit, stands }), remove(A)));

    expect(s1.units[0]?.standIds).toEqual([C, B]);
    expect(s1.stands.find(({ id }) => id === C)).toMatchObject({
      position: { x: 100, y: 100 },
      facing: 900,
    });
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });
});
