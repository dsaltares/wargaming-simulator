import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  unitOf,
} from "./fixtures.ts";

const B = "BBBBBBBBBBBBBBBBBBBBB";
const B_UNIT = "UBBBBBBBBBBBBBBBBBBBB";
const ROUND: Base = { shape: "round", diameter: 25 };

function moveUnits(unitIds: string[], x: number, y = 0): Command {
  return { type: "units.move", args: { unitIds, by: { x, y } } };
}

function positions(state: GameState, ids: readonly string[]) {
  return ids.map((id) => state.stands.find((stand) => stand.id === id)?.position);
}

function errorCode(result: CommandResult) {
  return result.ok ? undefined : result.error.code;
}

function regimentAndB(): GameState {
  const s0 = regimentOfSeven();
  return {
    ...s0,
    stands: [...s0.stands, standAt(B, ROUND, 250)],
    units: [...s0.units, unitOf(B_UNIT, [B])],
  };
}

describe("units.move", () => {
  it("[state.move-units#regiment] moves the regiment by (100, 50) keeping its layout", () => {
    const s1 = okState(applyCommand(regimentOfSeven(), moveUnits([REGIMENT_UNIT_ID], 100, 50)));

    expect(positions(s1, REGIMENT_STAND_IDS)).toEqual([
      { x: 100, y: 50 },
      { x: 125, y: 50 },
      { x: 150, y: 50 },
      { x: 100, y: 25 },
      { x: 125, y: 25 },
      { x: 150, y: 25 },
      { x: 100, y: 0 },
    ]);
  });

  it("[state.move-units#contact] stops the regiment by (175, 0), S3 touching B", () => {
    const s1 = okState(applyCommand(regimentAndB(), moveUnits([REGIMENT_UNIT_ID], 200)));

    expect(positions(s1, REGIMENT_STAND_IDS)[0]).toEqual({ x: 175, y: 0 });
    expect(positions(s1, REGIMENT_STAND_IDS)[2]).toEqual({ x: 225, y: 0 });
    expect(positions(s1, [B])).toEqual([{ x: 250, y: 0 }]);
  });

  it("[state.move-units#errors] rejects bad unit lists and moves nothing", () => {
    const s0 = newGame();
    const copy = structuredClone(s0);
    const commands = [
      moveUnits([B_UNIT], 10),
      moveUnits([], 10),
      moveUnits([NEW_GAME_UNIT_ID, NEW_GAME_UNIT_ID], 10),
    ];

    const results = commands.map((command) => applyCommand(s0, command));

    expect(results.map(errorCode)).toEqual([
      "unit-not-found",
      "invalid-unit-list",
      "invalid-unit-list",
    ]);
    expect(s0.stands[0]?.position).toEqual({ x: 0, y: 0 });
    expect(s0).toEqual(copy);
  });

  it("rejects an offset that is not two multiples of 0.1 mm", () => {
    const result = applyCommand(newGame(), moveUnits([NEW_GAME_UNIT_ID], 10.55));

    expect(errorCode(result)).toBe("invalid-position");
  });

  it("listed units never block each other", () => {
    const s0 = regimentAndB();

    const s1 = okState(applyCommand(s0, moveUnits([REGIMENT_UNIT_ID, B_UNIT], 200)));

    expect(positions(s1, [REGIMENT_STAND_IDS[0] ?? "", B])).toEqual([
      { x: 200, y: 0 },
      { x: 450, y: 0 },
    ]);
  });
});
