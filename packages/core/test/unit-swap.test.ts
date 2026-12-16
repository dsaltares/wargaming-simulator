import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { laidOutInCloseOrder } from "#/model/formation.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import {
  MIXED_IDS,
  MIXED_UNIT_ID,
  monsterUnit,
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  rejectedCode,
  standAt,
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

function swap(unitId: EntityId, a: EntityId, b: EntityId): Command {
  return { type: "unit.swap", args: { unitId, a, b } };
}

function positionsOf(state: ReturnType<typeof regimentOfSeven>, ids: readonly string[]) {
  return ids.map((id) => state.stands.find((s) => s.id === id)?.position);
}

describe("unit.swap", () => {
  it("[state.swap#swap] swaps S1 and S5: S5 at (0, 0), S1 at (25, -25), the rest unmoved", () => {
    const s0 = regimentOfSeven();

    const s1 = okState(applyCommand(s0, swap(REGIMENT_UNIT_ID, S1, S5)));

    expect(s1.units[0]?.standIds).toEqual([S5, S2, S3, S4, S1, S6, S7]);
    expect(positionsOf(s1, [S5, S1])).toEqual([
      { x: 0, y: 0 },
      { x: 25, y: -25 },
    ]);
    expect(positionsOf(s1, [S2, S3, S4, S6, S7])).toEqual(positionsOf(s0, [S2, S3, S4, S6, S7]));
  });

  it("[state.swap#mixed] swaps the monster to the front and re-packs the block", () => {
    const { a: A, m: M, b: B, c: C, d: D } = MIXED_IDS;

    const s1 = okState(applyCommand(monsterUnit(), swap(MIXED_UNIT_ID, A, M)));

    expect(s1.units[0]?.standIds).toEqual([M, A, B, C, D]);
    expect(positionsOf(s1, [M, A, B, C, D])).toEqual([
      { x: 10, y: -10 },
      { x: 40, y: 0 },
      { x: 40, y: -20 },
      { x: 0, y: -40 },
      { x: 20, y: -40 },
    ]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[state.swap#errors] returns each code in turn and moves no stand", () => {
    const regiment = regimentOfSeven();
    const round: Base = { shape: "round", diameter: 25 };
    const [B, C] = ["B".repeat(21), "C".repeat(21)] as [string, string];
    const skirmishId = "K".repeat(21);
    const s0 = tableWithUnits(
      { unit: regiment.units[0] ?? unitOf(REGIMENT_UNIT_ID, []), stands: regiment.stands },
      {
        unit: unitOf(skirmishId, [B, C]),
        stands: [standAt(B, round, 200), standAt(C, round, 240)],
      },
    );

    expect(
      [
        swap("Z".repeat(21), S1, S2),
        swap(REGIMENT_UNIT_ID, S1, B),
        swap(REGIMENT_UNIT_ID, S1, S1),
        swap(skirmishId, B, C),
      ].map((command) => rejectedCode(s0, command)),
    ).toEqual(["unit-not-found", "stand-not-in-unit", "invalid-stand-list", "not-close-order"]);
  });

  it("[state.relayout#anchor] swaps S1 and S3: S3 at (0, 0) and S1 at (50, 0)", () => {
    const s1 = okState(applyCommand(regimentOfSeven(), swap(REGIMENT_UNIT_ID, S1, S3)));

    expect(positionsOf(s1, [S3, S1])).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ]);
  });

  it("fails with base-misfit when the swap flips the slot-size tie", () => {
    const square = (size: number): Base => ({ shape: "rect", width: size, depth: size });
    const ids = ["P", "Q", "R", "T"].map((letter) => letter.repeat(21)) as [
      string,
      string,
      string,
      string,
    ];
    const sizes = [40, 20, 20, 40];
    const stands = laidOutInCloseOrder(
      ids.map((id, i) => standAt(id, square(sizes[i] ?? 20), 0, 0)),
      1,
    );
    const s0 = tableWithUnits({
      unit: unitOf(MIXED_UNIT_ID, ids, { type: "close-order", files: 1 }),
      stands,
    });

    expect(GameStateSchema.safeParse(s0).success).toBe(true);
    expect(rejectedCode(s0, swap(MIXED_UNIT_ID, ids[0], ids[1]))).toBe("base-misfit");
  });

  it("fails with no-room when the re-packed block fits nowhere", () => {
    const { a: A, m: M, b: B } = MIXED_IDS;
    const wall = standAt("X".repeat(21), { shape: "rect", width: 1829, depth: 1171 }, 0, -24);
    const square = (size: number): Base => ({ shape: "rect", width: size, depth: size });
    const stands = [standAt(A, square(20), 0, 595), standAt(M, square(40), 30, 585)];
    stands.push(standAt(B, square(20), 0, 575));
    const s0 = tableWithUnits(
      { unit: unitOf("W".repeat(21), [wall.id]), stands: [wall] },
      { unit: unitOf(MIXED_UNIT_ID, [A, M, B], { type: "close-order", files: 3 }), stands },
    );

    expect(GameStateSchema.safeParse(s0).success).toBe(true);
    expect(rejectedCode(s0, swap(MIXED_UNIT_ID, M, B))).toBe("no-room");
  });
});
