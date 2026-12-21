import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import type { Base } from "#/model/base.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { withToken, withWounds } from "#/model/tokens.ts";
import {
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  rejectedCode,
  standAt as stand,
  tableWithUnits,
  unitOf,
} from "./fixtures.ts";

const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const ONE = "OneXXXXXXXXXXXXXXXXXX";
const TWO = "TwoXXXXXXXXXXXXXXXXXX";
const LONER = "LonerXXXXXXXXXXXXXXXX";
const SPEARMEN = "SpearmenXXXXXXXXXXXXX";
const UNKNOWN = "UnknownXXXXXXXXXXXXXX";
const SQUARE: Base = { shape: "rect", width: 25, depth: 25 };

function removeUnits(...unitIds: string[]): Command {
  return { type: "units.remove", args: { unitIds } };
}

function rename(unitId: string, name: string): Command {
  return { type: "unit.rename", args: { unitId, name } };
}

function ungroup(unitId: string, ...units: { id: string; name: string }[]): Command {
  return { type: "unit.ungroup", args: { unitId, units } };
}

/** The unit of `state.ungroup#regiment`: "Spearmen", 2 files of `A` at (0, 0) and `B` at (25, 0). */
function spearmen(): GameState {
  return tableWithUnits({
    unit: unitOf(SPEARMEN, [A, B], { type: "close-order", files: 2 }, "Spearmen"),
    stands: [stand(A, SQUARE, 0), stand(B, SQUARE, 25)],
  });
}

describe("units.remove", () => {
  it("[state.remove-units#remove] removing the regiment leaves only B and its unit", () => {
    const regiment = regimentOfSeven();
    const s0: GameState = {
      ...regiment,
      stands: [...regiment.stands, stand(B, SQUARE, 300)],
      units: [...regiment.units, unitOf(LONER, [B])],
    };

    const s1 = okState(applyCommand(s0, removeUnits(REGIMENT_UNIT_ID)));

    expect(s1.units.map(({ id }) => id)).toEqual([LONER]);
    expect(s1.stands.map(({ id }) => id)).toEqual([B]);
    expect(s1.stands[0]).toBe(s0.stands[7]);
  });

  it("[state.remove-units#errors] an unknown unit and an empty list remove nothing", () => {
    const s0 = newGame();

    expect(rejectedCode(s0, removeUnits(UNKNOWN))).toBe("unit-not-found");
    expect(rejectedCode(s0, removeUnits())).toBe("invalid-unit-list");
    expect(s0.units.map(({ id }) => id)).toEqual([NEW_GAME_UNIT_ID]);
  });

  it("fails with invalid-unit-list on a repeated ID", () => {
    expect(rejectedCode(newGame(), removeUnits(NEW_GAME_UNIT_ID, NEW_GAME_UNIT_ID))).toBe(
      "invalid-unit-list",
    );
  });

  it("fails atomically when one of several units is unknown", () => {
    expect(rejectedCode(newGame(), removeUnits(NEW_GAME_UNIT_ID, UNKNOWN))).toBe("unit-not-found");
  });
});

describe("unit.rename", () => {
  it('[state.rename-unit#rename] renames to "Skinks", then refuses "Skinks "', () => {
    const s1 = okState(applyCommand(newGame(), rename(NEW_GAME_UNIT_ID, "Skinks")));

    expect(s1.units[0]?.name).toBe("Skinks");
    expect(rejectedCode(s1, rename(NEW_GAME_UNIT_ID, "Skinks "))).toBe("invalid-name");
    expect(s1.units[0]?.name).toBe("Skinks");
  });

  it("fails with unit-not-found for an unknown unit", () => {
    expect(rejectedCode(newGame(), rename(UNKNOWN, "Skinks"))).toBe("unit-not-found");
  });
});

describe("unit.ungroup", () => {
  it("[state.ungroup#regiment] makes Spearmen 1 holding A and Spearmen 2 holding B, unmoved", () => {
    const s0 = spearmen();

    const s1 = okState(
      applyCommand(
        s0,
        ungroup(SPEARMEN, { id: ONE, name: "Spearmen 1" }, { id: TWO, name: "Spearmen 2" }),
      ),
    );

    const oneFile = { type: "close-order", files: 1 };
    expect(s1.units).toEqual([
      { id: ONE, name: "Spearmen 1", formation: oneFile, standIds: [A] },
      { id: TWO, name: "Spearmen 2", formation: oneFile, standIds: [B] },
    ]);
    expect(s1.stands).toBe(s0.stands);
    expect(GameStateSchema.safeParse(s1).success).toBe(true);
  });

  it("[token.ungroup#copy] both new units have pinned 2 and B keeps its 1 wound", () => {
    const plain = spearmen();
    const s0 = {
      ...plain,
      stands: plain.stands.map((s) => (s.id === B ? withWounds(s, 1) : s)),
      units: plain.units.map((unit) => withToken(unit, "pinned", 2)),
    };

    const s1 = okState(
      applyCommand(
        s0,
        ungroup(SPEARMEN, { id: ONE, name: "Spearmen 1" }, { id: TWO, name: "Spearmen 2" }),
      ),
    );

    expect(s1.units.map(({ tokens }) => tokens)).toEqual([
      [{ kind: "pinned", count: 2 }],
      [{ kind: "pinned", count: 2 }],
    ]);
    expect(s1.stands.find(({ id }) => id === B)?.wounds).toBe(1);
  });

  it("[state.ungroup#count] fails with invalid-unit-list given one entry for two stands", () => {
    expect(rejectedCode(spearmen(), ungroup(SPEARMEN, { id: ONE, name: "Spearmen 1" }))).toBe(
      "invalid-unit-list",
    );
  });

  it("keeps the skirmish chain and spread and the unit's place in the list", () => {
    const skirmish = { type: "skirmish", chain: 50, spread: 100 } as const;
    const s0 = tableWithUnits(
      { unit: unitOf(LONER, [NEW_GAME_STAND_ID]), stands: [stand(NEW_GAME_STAND_ID, SQUARE, 300)] },
      {
        unit: unitOf(SPEARMEN, [A, B], skirmish),
        stands: [stand(A, SQUARE, 0), stand(B, SQUARE, 60)],
      },
    );

    const s1 = okState(
      applyCommand(s0, ungroup(SPEARMEN, { id: ONE, name: "One" }, { id: TWO, name: "Two" })),
    );

    expect(s1.units.map(({ id }) => id)).toEqual([LONER, ONE, TWO]);
    expect(s1.units[0]).toBe(s0.units[0]);
    expect(s1.units[1]?.formation).toEqual(skirmish);
    expect(s1.units[2]?.formation).toEqual(skirmish);
  });

  it.each([
    ["an unknown unit", ungroup(UNKNOWN, { id: ONE, name: "One" }), "unit-not-found"],
    [
      "an ID in use",
      ungroup(SPEARMEN, { id: A, name: "One" }, { id: TWO, name: "Two" }),
      "duplicate-id",
    ],
    [
      "a repeated new ID",
      ungroup(SPEARMEN, { id: ONE, name: "One" }, { id: ONE, name: "Two" }),
      "duplicate-id",
    ],
    [
      "a blank name",
      ungroup(SPEARMEN, { id: ONE, name: "One" }, { id: TWO, name: "" }),
      "invalid-name",
    ],
  ])("fails atomically on %s", (_label, command, code) => {
    expect(rejectedCode(spearmen(), command)).toBe(code);
  });
});

describe("unit command JSON", () => {
  it.each([
    '{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}',
    '{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}',
    '{"type":"unit.rotate","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","facing":450}}',
    '{"type":"units.wheel","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"pivot":"right","turn":-450}}',
    '{"type":"units.turn","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5","Uakgb_J5m9g-0JDMbcJqL"],"turn":150}}',
    '{"type":"units.remove","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"]}}',
    '{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"]}}}',
    '{"type":"unit.ungroup","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","units":[{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Skinks 1"}]}}',
    '{"type":"unit.rename","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","name":"Saurus"}}',
    '{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4}}}',
    '{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"stagger":3}}',
    '{"type":"unit.swap","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","a":"V1StGXR8_Z5jdHi6B-myT","b":"Uakgb_J5m9g-0JDMbcJqL"}}',
  ])("[state.unit-commands#json] decodes and encodes back %s", (text) => {
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });
});

describe("unit.reform JSON", () => {
  it.each([
    '{"type":"unit.reform","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4},"face":"left"}}',
    '{"type":"unit.reform","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"face":"front","stagger":3}}',
  ])("[state.unit-commands#reform-json] decodes and encodes back %s", (text) => {
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });
});

describe("unit.formation stagger", () => {
  const Staggered =
    '{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"stagger":3}}';

  it.each(["0", "2.5"])("[state.stagger-arg#range] rejects stagger %s at args.stagger", (value) => {
    const decoded = decodeJson(
      CommandSchema,
      Staggered.replace('"stagger":3', `"stagger":${value}`),
    );

    expect(decoded).toEqual({
      ok: false,
      error: { code: "invalid-shape", path: "args.stagger", message: expect.stringMatching(/./) },
    });
  });
});
