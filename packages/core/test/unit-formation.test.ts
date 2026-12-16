import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import type { Formation } from "#/model/unit.ts";
import {
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt as stand,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const X = "XXXXXXXXXXXXXXXXXXXXX";
const SKINKS = "SkinksXXXXXXXXXXXXXXX";
const BLOCKER = "BlockerXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const SKIRMISH: Formation = { type: "skirmish", chain: 25, spread: 229 };

function setFormation(unitId: string, formation: Formation): Command {
  return { type: "unit.formation", args: { unitId, formation } };
}

function positions(state: GameState): [number, number][] {
  return state.stands.map(({ position }) => [position.x, position.y]);
}

/** Applies the command, expecting an error and the state left exactly as it was. */
function rejectedCode(s0: GameState, command: Command) {
  const copy = structuredClone(s0);
  const result: CommandResult = applyCommand(s0, command);
  expect(result).not.toHaveProperty("state");
  expect(s0).toEqual(copy);
  return result.ok ? undefined : result.error.code;
}

function skinks(bBase: Base = SQUARE): GameState {
  return tableWithUnits({
    unit: unitOf(SKINKS, [A, B], SKIRMISH),
    stands: [stand(A, SQUARE, 0), stand(B, bBase, 60, 40, 900)],
  });
}

describe("unit.formation", () => {
  it("[state.set-formation#to-skirmish] moves no stand and makes the regiment skirmish", () => {
    const s0 = regimentOfSeven();

    const s1 = okState(applyCommand(s0, setFormation(REGIMENT_UNIT_ID, SKIRMISH)));

    expect(s1.stands).toBe(s0.stands);
    expect(s1.units[0]?.formation).toEqual(SKIRMISH);
  });

  it("[state.set-formation#files] lays the regiment out in 4 files from S1", () => {
    const s0 = regimentOfSeven();

    const s1 = okState(
      applyCommand(s0, setFormation(REGIMENT_UNIT_ID, { type: "close-order", files: 4 })),
    );

    expect(s1.stands.map(({ id }) => id)).toEqual(REGIMENT_STAND_IDS);
    expect(positions(s1)).toEqual([
      [0, 0],
      [25, 0],
      [50, 0],
      [75, 0],
      [0, -25],
      [25, -25],
      [50, -25],
    ]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[state.set-formation#to-close-order] forms A and B up at (0, 0) and (25, 0) facing 0", () => {
    const s1 = okState(
      applyCommand(skinks(), setFormation(SKINKS, { type: "close-order", files: 2 })),
    );

    expect(s1.stands.map(({ position, facing }) => [position.x, position.y, facing])).toEqual([
      [0, 0, 0],
      [25, 0, 0],
    ]);
  });

  it("moves a block that lands on another unit aside", () => {
    const s0: GameState = {
      ...skinks(),
      stands: [...skinks().stands, stand(X, SQUARE, 25)],
      units: [...skinks().units, unitOf(BLOCKER, [X])],
    };

    const s1 = okState(applyCommand(s0, setFormation(SKINKS, { type: "close-order", files: 2 })));

    expect(positions(s1)).toEqual([
      [0, -25],
      [25, -25],
      [25, 0],
    ]);
  });

  it.each([
    ["an unknown unit", setFormation(UNKNOWN, SKIRMISH), skinks(), "unit-not-found"],
    [
      "zero files",
      setFormation(SKINKS, { type: "close-order", files: 0 }),
      skinks(),
      "invalid-formation",
    ],
    [
      "mixed bases",
      setFormation(SKINKS, { type: "close-order", files: 2 }),
      skinks({ shape: "rect", width: 20, depth: 20 }),
      "mixed-bases",
    ],
    [
      "no room",
      setFormation(SKINKS, { type: "close-order", files: 1 }),
      tableWithUnits(
        {
          unit: unitOf(BLOCKER, [X]),
          stands: [stand(X, { shape: "rect", width: 1829, depth: 1171 }, 0, -24)],
        },
        {
          unit: unitOf(SKINKS, [A, B], SKIRMISH),
          stands: [stand(A, SQUARE, 0, 585), stand(B, SQUARE, 100, 585)],
        },
      ),
      "no-room",
    ],
  ])("fails, changing nothing, on %s", (_label, command, s0, code) => {
    expect(rejectedCode(s0, command)).toBe(code);
  });
});
