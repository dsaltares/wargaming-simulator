import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { standsOverlap } from "#/model/overlap.ts";
import { moveGroup, straightOffset } from "#/model/placement.ts";
import {
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt as stand,
  tableWith as table,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function move(standId: string, x: number, y = 0): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

function moveAll(standIds: string[], x: number, y = 0): Command {
  return { type: "stands.move", args: { standIds, by: { x, y } } };
}

function positionOf(state: GameState, id: string) {
  return state.stands.find((s) => s.id === id)?.position;
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

function touching(state: GameState, a: string, b: string): boolean {
  const first = state.stands.find((s) => s.id === a);
  const second = state.stands.find((s) => s.id === b);
  if (first === undefined || second === undefined) {
    throw new Error("missing stand");
  }
  const nudged = { ...first, position: { ...first.position, x: first.position.x + 1 } };
  return !standsOverlap(first, second) && standsOverlap(nudged, second);
}

describe("stand.move between stands", () => {
  it("[state.move-stand#jump] reaches a free target past B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, move(A, 200)));

    expect(positionOf(s1, A)).toEqual({ x: 200, y: 0 });
    expect(positionOf(s1, B)).toEqual({ x: 100, y: 0 });
  });

  it("[state.move-stand#through] passes over B and ends touching C at 175", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100), stand(C, ROUND, 200));

    const s1 = okState(applyCommand(s0, move(A, 200)));

    expect(positionOf(s1, A)).toEqual({ x: 175, y: 0 });
    expect(touching(s1, A, C)).toBe(true);
  });

  it("[state.move-stand#contact] stops at 75, touching B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, move(A, 100)));

    expect(positionOf(s1, A)).toEqual({ x: 75, y: 0 });
    expect(positionOf(s1, B)).toEqual({ x: 100, y: 0 });
    expect(touching(s1, A, B)).toBe(true);
  });

  it("[state.move-stand#clamp-then-contact] clamps to 902, then stops at 870 touching B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 895));

    const s1 = okState(applyCommand(s0, move(A, 2000)));

    expect(positionOf(s1, A)).toEqual({ x: 870, y: 0 });
    expect(touching(s1, A, B)).toBe(true);
  });

  it("[state.contact#touching-moves-away] A touching B moves away to (0, 0)", () => {
    const s0 = table(stand(A, SQUARE, 75), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, move(A, 0)));

    expect(positionOf(s1, A)).toEqual({ x: 0, y: 0 });
  });

  it("[state.contact#no-room] succeeds and leaves A at 75 when no step nearer is free", () => {
    const s0 = table(stand(A, SQUARE, 75), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, move(A, 110)));

    expect(positionOf(s1, A)).toEqual({ x: 75, y: 0 });
  });

  it("succeeds unchanged when even the start overlaps", () => {
    const s0 = table(stand(A, SQUARE, 90), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, move(A, 110)));

    expect(positionOf(s1, A)).toEqual({ x: 90, y: 0 });
  });

  it("ends short of a turned stand at a position to 0.1 mm", () => {
    const square40: Base = { shape: "rect", width: 40, depth: 40 };
    const s0 = table(stand(B, square40, 200, 0, 2829), stand(C, square40, -608, -73, 980));

    const s1 = okState(applyCommand(s0, move(C, 193, 18)));

    expect(GameStateSchema.safeParse(s1).success).toBe(true);
    expect(positionOf(s1, C)).toEqual({ x: 160.2, y: 14.3 });
  });
});

describe("stand.move in close order", () => {
  it("[state.move-stand#close-order] refuses S5 of the regiment and moves no stand", () => {
    const s0 = regimentOfSeven();
    const [, , , , s5] = REGIMENT_STAND_IDS;

    const result = applyCommand(s0, move(s5 ?? "", 300));

    expect(errorCode(result)).toBe("stand-in-close-order");
    expect(s0).toEqual(regimentOfSeven());
  });

  it("[state.move-stand#close-order-single] moves the only stand of a one-file unit", () => {
    const s0 = tableWithUnits({
      unit: unitOf(C, [A], { type: "close-order", files: 1 }),
      stands: [stand(A, SQUARE, 0)],
    });

    expect(positionOf(okState(applyCommand(s0, move(A, 300))), A)).toEqual({ x: 300, y: 0 });
  });
});

describe("stands.move", () => {
  it("[state.move-group#together] moves A and B by (50, 20)", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, moveAll([A, B], 50, 20)));

    expect(positionOf(s1, A)).toEqual({ x: 50, y: 20 });
    expect(positionOf(s1, B)).toEqual({ x: 150, y: 20 });
  });

  it("[state.move-group#clamp] stops the group together at the east edge", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    const s1 = okState(applyCommand(s0, moveAll([A, B], 900)));

    expect(positionOf(s1, A)).toEqual({ x: 802, y: 0 });
    expect(positionOf(s1, B)).toEqual({ x: 902, y: 0 });
  });

  it("[state.move-group#contact] stops A and C short of the unlisted B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(C, SQUARE, 0, 50), stand(B, ROUND, 100, 50));

    const s1 = okState(applyCommand(s0, moveAll([A, C], 100)));

    expect(positionOf(s1, A)).toEqual({ x: 75, y: 0 });
    expect(positionOf(s1, C)).toEqual({ x: 75, y: 50 });
    expect(positionOf(s1, B)).toEqual({ x: 100, y: 50 });
  });

  it("[state.move-group#jump] reaches a free offset past B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(C, SQUARE, 0, 50), stand(B, ROUND, 100, 50));

    const s1 = okState(applyCommand(s0, moveAll([A, C], 200)));

    expect(positionOf(s1, A)).toEqual({ x: 200, y: 0 });
    expect(positionOf(s1, C)).toEqual({ x: 200, y: 50 });
  });

  it("[state.move-group#errors] rejects bad lists and offsets and moves nothing", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));
    const copy = structuredClone(s0);
    const commands = [
      moveAll([A, C], 10),
      moveAll([], 10),
      moveAll([A, A], 10),
      moveAll([A], 10.55),
    ];

    const results = commands.map((command) => applyCommand(s0, command));

    expect(results.map(errorCode)).toEqual([
      "stand-not-found",
      "invalid-stand-list",
      "invalid-stand-list",
      "invalid-position",
    ]);
    expect(s0).toEqual(copy);
  });

  it("listed stands never block each other", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 25));

    const s1 = okState(applyCommand(s0, moveAll([A, B], -10, 5)));

    expect(positionOf(s1, A)).toEqual({ x: -10, y: 5 });
    expect(positionOf(s1, B)).toEqual({ x: 15, y: 5 });
  });
});

describe("stands.move in close order", () => {
  it("[state.move-group#close-order] refuses S1 and S2 of the regiment and moves no stand", () => {
    const s0 = regimentOfSeven();
    const [s1, s2] = REGIMENT_STAND_IDS;

    const result = applyCommand(s0, moveAll([s1 ?? "", s2 ?? ""], 10));

    expect(errorCode(result)).toBe("stand-in-close-order");
    expect(s0).toEqual(regimentOfSeven());
  });
});

describe("moveGroup", () => {
  it("steps a diagonal move back along its line", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100, 100));

    expect(moveGroup(s0, [A], { x: 100, y: 100 })).toEqual({ x: 78.2, y: 78.2 });
  });
});

describe("straightOffset", () => {
  it("[drag.straight#turned] projects the target onto a turned facing", () => {
    const s0 = table(stand(A, SQUARE, 0, 0, 450));

    const by = straightOffset(s0, [A], { x: 100, y: 0 }, 450);

    expect(by).toEqual({ x: 50, y: 50 });
    expect(moveGroup(s0, [A], by)).toEqual({ x: 50, y: 50 });
  });

  it("[drag.straight#contact] stops short of a stand on the line", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 0, 100));

    const by = straightOffset(s0, [A], { x: 20, y: 100 }, 0);

    expect(by).toEqual({ x: 0, y: 100 });
    expect(moveGroup(s0, [A], by)).toEqual({ x: 0, y: 75 });
  });

  it("stays on the line at the table edge rather than sliding along it", () => {
    const s0 = table(stand(A, ROUND, 850, 0, 450));

    const by = straightOffset(s0, [A], { x: 100, y: 100 }, 450);

    expect(by).toEqual({ x: 52, y: 52 });
    expect(moveGroup(s0, [A], by)).toEqual({ x: 52, y: 52 });
  });

  it("limits a backward move by the edge behind", () => {
    const s0 = table(stand(A, SQUARE, 0, -580));

    expect(straightOffset(s0, [A], { x: 30, y: -100 }, 0)).toEqual({ x: 0, y: -17 });
  });

  it("limits the group by its every stand", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, SQUARE, 800, 0));

    expect(straightOffset(s0, [A, B], { x: 300, y: 5 }, 900)).toEqual({ x: 102, y: 0 });
  });
});
