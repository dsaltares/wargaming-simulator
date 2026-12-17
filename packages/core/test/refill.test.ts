import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { laidOutInCloseOrder, refill } from "#/model/formation.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { withToken, withWounds } from "#/model/tokens.ts";
import {
  LONE_SKIRMISH,
  MIXED_IDS,
  monsterUnit,
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  rejectedCode,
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
    expect(refill(s0.stands, 2, new Set([A, C]))).toEqual([E, B, D]);

    const s1 = okState(applyCommand(s0, remove(A, C)));

    expect(s1.units[0]?.standIds).toEqual([E, B, D]);
    expect(positionsOf(s1, [E, B, D])).toEqual([
      { x: 0, y: 0 },
      { x: 25, y: 0 },
      { x: 0, y: -25 },
    ]);
  });

  it("[token.follow#refill] E keeps its 2 wounds through the refill and the move", () => {
    const plain = fiveInTwoFiles();
    const s0 = {
      ...plain,
      stands: plain.stands.map((s) => (s.id === E ? withWounds(s, 2) : s)),
      units: plain.units.map((unit) => withToken(unit, "pinned", 1)),
    };

    const s1 = okState(applyCommand(s0, remove(A, C)));
    const s2 = okState(
      applyCommand(s1, { type: "units.move", args: { unitIds: [UNIT], by: { x: 100, y: 0 } } }),
    );

    const byId = (id: string) => s2.stands.find((s) => s.id === id);
    expect(byId(E)?.position).toEqual({ x: 100, y: 0 });
    expect(byId(E)?.wounds).toBe(2);
    expect(byId(B)).not.toHaveProperty("wounds");
    expect(byId(D)).not.toHaveProperty("wounds");
    expect(s2.units[0]?.tokens).toEqual([{ kind: "pinned", count: 1 }]);
  });

  it("leaves the stand IDs as they are when nothing leaves", () => {
    expect(refill(fiveInTwoFiles().stands, 2, new Set())).toEqual([A, B, C, D, E]);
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

describe("refill over blocks", () => {
  const { a: Ma, m: M, b: Mb, c: Mc, d: Md } = MIXED_IDS;

  it("[state.refill#mixed] losing M: A, D, C, B at (0, 0), (20, 0), (40, 0), (0, -20)", () => {
    const s1 = okState(applyCommand(monsterUnit(), remove(M)));

    expect(s1.units[0]?.standIds).toEqual([Ma, Md, Mc, Mb]);
    expect(positionsOf(s1, [Ma, Md, Mc, Mb])).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 40, y: 0 },
      { x: 0, y: -20 },
    ]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[state.refill#big-stays] losing A: D, M, B, C with D at (0, 0) and M still at (30, -10)", () => {
    const s1 = okState(applyCommand(monsterUnit(), remove(Ma)));

    expect(s1.units[0]?.standIds).toEqual([Md, M, Mb, Mc]);
    expect(positionsOf(s1, [Md, M])).toEqual([
      { x: 0, y: 0 },
      { x: 30, y: -10 },
    ]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });
});

describe("stands leaving a mixed unit", () => {
  const square = (size: number): Base => ({ shape: "rect", width: size, depth: size });

  function closeOrder(files: number, sizes: number[]) {
    const ids = sizes.map((_, i) => `Mix${i}`.padEnd(21, "X"));
    const placed = ids.map((id, i) => stand(id, square(sizes[i] ?? 20), 0, 0));
    const stands = laidOutInCloseOrder(placed, files);
    return {
      ids,
      state: tableWithUnits({ unit: unitOf(UNIT, ids, { type: "close-order", files }), stands }),
    };
  }

  it("fails with base-misfit when grouping away the stands that set the slot size", () => {
    const { ids, state } = closeOrder(3, [20, 20, 20, 40, 40, 60]);
    const unit = unitOf("GGGGGGGGGGGGGGGGGGGGG", ids.slice(0, 3), LONE_SKIRMISH);

    expect(rejectedCode(state, { type: "unit.group", args: { unit } })).toBe("base-misfit");
  });

  it("fails with base-misfit when a tie leaves a block wider than the files", () => {
    const { ids, state } = closeOrder(1, [20, 40, 40]);

    expect(rejectedCode(state, remove(ids[2] ?? ""))).toBe("base-misfit");
  });
});
