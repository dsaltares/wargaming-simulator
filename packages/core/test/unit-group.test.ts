import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import type { Command } from "#/commands/command.ts";
import type { CommandResult } from "#/commands/command-result.ts";
import type { Base } from "#/model/base.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import type { Formation } from "#/model/unit.ts";
import {
  LONE_SKIRMISH,
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt as stand,
  tableWith,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const C = "CCCCCCCCCCCCCCCCCCCCC";
const X = "XXXXXXXXXXXXXXXXXXXXX";
const LONER = "LonerXXXXXXXXXXXXXXXX";
const NEW_UNIT = "NewUnitXXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };
const SMALL_SQUARE: Base = { shape: "rect", width: 20, depth: 20 };
const WIDE: Base = { shape: "rect", width: 40, depth: 20 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const [S1 = "", S2 = "", S3 = "", S4 = "", S5 = "", S6 = "", S7 = ""] = REGIMENT_STAND_IDS;

function group(standIds: string[], formation: Formation, id = NEW_UNIT): Command {
  return { type: "unit.group", args: { unit: unitOf(id, standIds, formation, "Group") } };
}

function closeOrder(files: number): Formation {
  return { type: "close-order", files };
}

function at(state: GameState, id: string) {
  const found = state.stands.find((candidate) => candidate.id === id);
  return found === undefined ? undefined : [found.position.x, found.position.y, found.facing];
}

/** Applies the command, expecting an error and the state left exactly as it was. */
function rejectedCode(s0: GameState, command: Command) {
  const copy = structuredClone(s0);
  const result: CommandResult = applyCommand(s0, command);
  expect(result).not.toHaveProperty("state");
  expect(s0).toEqual(copy);
  return result.ok ? undefined : result.error.code;
}

describe("unit.group", () => {
  it("[state.group#close-order] lays B and C out from A, all facing 900, in the only unit", () => {
    const s0 = tableWith(stand(A, WIDE, 0, 0, 900), stand(B, WIDE, 100), stand(C, WIDE, 200, 50));

    const s1 = okState(applyCommand(s0, group([A, B, C], closeOrder(2))));

    expect([at(s1, A), at(s1, B), at(s1, C)]).toEqual([
      [0, 0, 900],
      [0, -40, 900],
      [-20, 0, 900],
    ]);
    expect(s1.units.map(({ id }) => id)).toEqual([NEW_UNIT]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[state.group#skirmish] keeps A and B where they were, in one unit", () => {
    const s0 = tableWith(stand(A, ROUND_25, 0), stand(B, ROUND_25, 60, 10));

    const s1 = okState(applyCommand(s0, group([A, B], LONE_SKIRMISH)));

    expect([at(s1, A), at(s1, B)]).toEqual([
      [0, 0, 0],
      [60, 10, 0],
    ]);
    expect(s1.units).toHaveLength(1);
  });

  it("[state.group#from-regiment] refills the regiment and moves the new unit by (-25, 0)", () => {
    const regiment = regimentOfSeven();
    const s0: GameState = {
      ...regiment,
      stands: [...regiment.stands, stand(B, SQUARE, 300)],
      units: [...regiment.units, unitOf(LONER, [B])],
    };

    const s1 = okState(applyCommand(s0, group([B, S1], LONE_SKIRMISH)));

    const [regimentAfter, newUnit] = s1.units;
    expect(regimentAfter?.id).toBe(REGIMENT_UNIT_ID);
    expect(regimentAfter?.standIds).toEqual([S7, S2, S3, S4, S5, S6]);
    expect(at(s1, S7)).toEqual([0, 0, 0]);
    expect(newUnit?.id).toBe(NEW_UNIT);
    expect(s1.units).toHaveLength(2);
    expect(at(s1, B)).toEqual([275, 0, 0]);
    expect(at(s1, S1)).toEqual([-25, 0, 0]);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[state.group#nudged] moves the pair by (0, -25) off C", () => {
    const s0 = tableWith(stand(A, SQUARE, 0), stand(B, SQUARE, -200), stand(C, SQUARE, 25));

    const s1 = okState(applyCommand(s0, group([A, B], closeOrder(2))));

    expect([at(s1, A), at(s1, B)]).toEqual([
      [0, -25, 0],
      [25, -25, 0],
    ]);
    expect(at(s1, C)).toEqual([25, 0, 0]);
  });

  it("keeps the stands list in its order", () => {
    const s0 = tableWith(stand(A, SQUARE, 0), stand(B, SQUARE, -200), stand(C, SQUARE, 300));

    const s1 = okState(applyCommand(s0, group([C, A], closeOrder(2))));

    expect(s1.stands.map(({ id }) => id)).toEqual([A, B, C]);
    expect(at(s1, C)).toEqual([300, 0, 0]);
    expect(at(s1, A)).toEqual([325, 0, 0]);
  });
});

describe("unit.group errors", () => {
  it("[state.placement#no-room] fails with no-room when a 1-file block fits nowhere", () => {
    const s0 = tableWith(
      stand(X, { shape: "rect", width: 1829, depth: 1171 }, 0, -24),
      stand(A, SQUARE, 0, 585),
      stand(B, SQUARE, 100, 585),
    );

    expect(rejectedCode(s0, group([A, B], closeOrder(1)))).toBe("no-room");
  });

  it("[state.group-errors#codes] returns mixed-bases and stand-not-found, changing nothing", () => {
    const s0 = tableWith(stand(A, SQUARE, 0), stand(B, SMALL_SQUARE, 100));

    expect(rejectedCode(s0, group([A, B], closeOrder(2)))).toBe("mixed-bases");
    expect(rejectedCode(s0, group([A, UNKNOWN], LONE_SKIRMISH))).toBe("stand-not-found");
    expect(s0.units).toHaveLength(2);
  });

  it.each([
    ["an empty list", group([], LONE_SKIRMISH), "invalid-stand-list"],
    ["a repeated stand", group([A, A], LONE_SKIRMISH), "invalid-stand-list"],
    ["a unit ID in use", group([A], LONE_SKIRMISH, B), "duplicate-id"],
    ["zero files", group([A], closeOrder(0)), "invalid-formation"],
    [
      "a blank name",
      { type: "unit.group", args: { unit: { ...unitOf(NEW_UNIT, [A]), name: "" } } } as Command,
      "invalid-name",
    ],
  ])("fails with the right code on %s", (_label, command, code) => {
    const s0 = tableWith(stand(A, SQUARE, 0), stand(B, SQUARE, 100));

    expect(rejectedCode(s0, command)).toBe(code);
  });
});
