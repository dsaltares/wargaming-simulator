import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { CommandSchema } from "#/commands/command.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { CAMP_KIND_IDS } from "#/triumph/camp.ts";
import { newGame, rejectedCode, standAt, unitOf } from "#test/fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const A = "AAAAAAAAAAAAAAAAAAAAA";

function withAfterFacing(fields: string): string {
  return DEFAULT_GAME_JSON.replace('"facing":0}', `"facing":0${fields}}`);
}

function invalidAt(path: string) {
  return { ok: false, error: { code: "invalid-shape", path, message: expect.stringMatching(/./) } };
}

function lonelyCamp(): GameState {
  return {
    table: { width: 960, depth: 640, mat: "grass" },
    terrain: [],
    stands: [{ ...standAt(A, { shape: "rect", width: 80, depth: 40 }, 0), camp: "camp" }],
    units: [unitOf("U1XXXXXXXXXXXXXXXXXXX", [A], undefined, "Camp")],
    rolls: [],
    game: "triumph",
  };
}

describe("a stand's camp", () => {
  it("lists the four kinds of camp in the order of camp.kinds", () => {
    expect(CAMP_KIND_IDS).toEqual(["camp", "fortified-camp", "pack-camels", "pack-donkeys"]);
  });

  it("[camp.state#json] decodes and encodes back a stand with a fortified camp", () => {
    const text = withAfterFacing(',"camp":"fortified-camp"');
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it.each([',"camp":"castle"', ',"camp":true', ',"troop":{"type":"spear"},"camp":"camp"'])(
    "[camp.state#invalid] rejects the stand with %s at stands.0.camp",
    (fields) => {
      expect(decodeJson(GameStateSchema, withAfterFacing(fields))).toEqual(
        invalidAt("stands.0.camp"),
      );
    },
  );

  it("leaves the camp field out of a game without camps", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
    expect(newGame().stands[0]).not.toHaveProperty("camp");
  });

  it("[camp.state#not-general] refuses to make a camp the general with no-troop", () => {
    const s0 = lonelyCamp();

    const command = { type: "stand.set-general", args: { standId: A, general: true } } as const;

    expect(rejectedCode(s0, command)).toBe("no-troop");
  });

  it.each(["unit.add", "table.paste"] as const)(
    "%s refuses a stand with both a troop and a camp",
    (type) => {
      const stand = { ...lonelyCamp().stands[0], troop: { type: "spear" } };
      const unitAdd = { unit: lonelyCamp().units[0], stands: [stand] };
      const args =
        type === "unit.add" ? unitAdd : { units: [unitAdd], terrain: [], looseTokens: [] };
      const path =
        type === "unit.add"
          ? ["args", "stands", 0, "camp"]
          : ["args", "units", 0, "stands", 0, "camp"];

      const parsed = CommandSchema.safeParse({ type, args });

      expect(parsed.error?.issues.map((issue) => issue.path)).toEqual([path]);
    },
  );
});
