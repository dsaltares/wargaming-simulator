import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { encodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  okState,
  standAt as stand,
  tableWith as table,
  tableWithUnits,
  unitId,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND: Base = { shape: "round", diameter: 25 };

function remove(...standIds: string[]): Command {
  return { type: "stands.remove", args: { standIds } };
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

describe("stands.remove", () => {
  it("[state.remove-stands#remove] removing A and C leaves exactly B", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100), stand(C, SQUARE, 200));

    const s1 = okState(applyCommand(s0, remove(A, C)));

    expect(s1.stands.map(({ id }) => id)).toEqual([B]);
    expect(s1.stands[0]).toBe(s0.stands[1]);
    expect(s1.units).toEqual([s0.units[1]]);
  });

  it("keeps the remaining stands in their order", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100), stand(C, SQUARE, 200));

    const s1 = okState(applyCommand(s0, remove(B)));

    expect(s1.stands.map(({ id }) => id)).toEqual([A, C]);
  });

  it("[state.remove-stands#all] removing a new game's stand leaves an empty table", () => {
    const s0 = newGame();

    const s1 = okState(applyCommand(s0, remove(NEW_GAME_STAND_ID)));

    expect(s1.stands).toEqual([]);
    expect(s1.units).toEqual([]);
    expect(encodeJson(GameStateSchema, s1)).toBe(
      '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[],"units":[],"rolls":[]}',
    );
  });

  it("[state.remove-stands#skirmish] removing A leaves B and C in the unit where they were", () => {
    const stands = [stand(A, ROUND, 0), stand(B, ROUND, 40), stand(C, ROUND, 80)];
    const s0 = tableWithUnits({ unit: unitOf(unitId(0), [A, B, C]), stands });

    const s1 = okState(applyCommand(s0, remove(A)));

    expect(s1.units[0]?.standIds).toEqual([B, C]);
    expect(s1.stands.map(({ position }) => position)).toEqual([
      { x: 40, y: 0 },
      { x: 80, y: 0 },
    ]);
  });

  it("keeps a unit's other fields and shares untouched units", () => {
    const s0 = tableWithUnits(
      {
        unit: unitOf(unitId(0), [A, B], LONE_SKIRMISH, "Skinks"),
        stands: [stand(A, ROUND, 0), stand(B, ROUND, 40)],
      },
      { unit: unitOf(unitId(1), [C]), stands: [stand(C, ROUND, 200)] },
    );

    const s1 = okState(applyCommand(s0, remove(B)));

    expect(s1.units[0]).toEqual({ ...s0.units[0], standIds: [A] });
    expect(s1.units[1]).toBe(s0.units[1]);
  });

  it("[state.remove-stands#unknown] fails with stand-not-found and removes nothing", () => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));
    const copy = structuredClone(s0);

    const result = applyCommand(s0, remove(A, C));

    expect(errorCode(result)).toBe("stand-not-found");
    expect(result).not.toHaveProperty("state");
    expect(s0).toEqual(copy);
  });

  it.each([
    ["an empty list", []],
    ["a repeated ID", [A, A]],
  ])("fails with invalid-stand-list on %s", (_label, ids) => {
    const s0 = table(stand(A, SQUARE, 0), stand(B, ROUND, 100));

    expect(errorCode(applyCommand(s0, remove(...ids)))).toBe("invalid-stand-list");
  });
});
