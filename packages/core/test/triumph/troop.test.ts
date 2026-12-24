import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { type GameState, GameStateSchema } from "#/model/game-state.ts";
import { TROOP_TYPE_IDS, type Troop } from "#/triumph/troop.ts";
import { newGame, okState, rejectedCode, standAt, unitOf } from "#test/fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const SET_GENERAL_JSON =
  '{"type":"stand.set-general","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","general":false}}';
const LISTED_TROOP =
  ',"troop":{"type":"knights","general":true,"halfPoints":7,"ally":true,"battleLine":"half","note":"Noble knights"}';
const A = "AAAAAAAAAAAAAAAAAAAAA";
const B = "BBBBBBBBBBBBBBBBBBBBB";
const KNIGHTS: Troop = { type: "knights" };
const KNIGHTS_GENERAL: Troop = { type: "knights", general: true };

function withAfterFacing(fields: string): string {
  return DEFAULT_GAME_JSON.replace('"facing":0}', `"facing":0${fields}}`);
}

/** The text of `troop.listed#json` with one of its troop's fields replaced. */
function listedWith(field: string): string {
  const key = field.slice(0, field.indexOf(":"));
  return withAfterFacing(LISTED_TROOP.replace(new RegExp(`${key}:[^,}]*`), field));
}

function setGeneral(standId: string, general: boolean) {
  return { type: "stand.set-general", args: { standId, general } } as const;
}

function invalidAt(path: string) {
  return { ok: false, error: { code: "invalid-shape", path, message: expect.stringMatching(/./) } };
}

function twoKnights(): GameState {
  const base = { shape: "rect", width: 40, depth: 30 } as const;
  return {
    table: { width: 960, depth: 640, mat: "grass" },
    terrain: [],
    stands: [
      { ...standAt(A, base, -100), troop: KNIGHTS },
      { ...standAt(B, base, 100), troop: KNIGHTS },
    ],
    units: [unitOf("U1XXXXXXXXXXXXXXXXXXX", [A]), unitOf("U2XXXXXXXXXXXXXXXXXXX", [B])],
    rolls: [],
    game: "triumph",
  };
}

function troopOf(state: GameState, standId: string) {
  return state.stands.find(({ id }) => id === standId)?.troop;
}

describe("a stand's troop", () => {
  it("lists the 26 troop types in the order of troop.types", () => {
    expect(TROOP_TYPE_IDS).toHaveLength(26);
    expect(TROOP_TYPE_IDS[0]).toBe("archers");
    expect(TROOP_TYPE_IDS[25]).toBe("elephants");
  });

  it.each([',"troop":{"type":"knights"}', ',"wounds":2,"troop":{"type":"spear","general":true}'])(
    "[troop.state#json] decodes and encodes back the stand with %s",
    (fields) => {
      const text = withAfterFacing(fields);
      const decoded = decodeJson(GameStateSchema, text);
      if (!decoded.ok) {
        throw new Error(decoded.error.message);
      }

      expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
    },
  );

  it.each([
    ['{"type":"ninjas"}', "stands.0.troop.type"],
    ['{"type":"spear","general":false}', "stands.0.troop.general"],
    ['{"general":true}', "stands.0.troop.type"],
  ])("[troop.state#invalid] rejects the troop %s at %s", (troop, path) => {
    const text = withAfterFacing(`,"troop":${troop}`);

    expect(decodeJson(GameStateSchema, text)).toEqual(invalidAt(path));
  });

  it("[troop.listed#json] decodes and encodes back a stand with what it keeps of its list", () => {
    const text = withAfterFacing(LISTED_TROOP);
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it.each([
    ['"halfPoints":8', "stands.0.troop.halfPoints"],
    ['"halfPoints":0', "stands.0.troop.halfPoints"],
    ['"ally":false', "stands.0.troop.ally"],
    ['"battleLine":"none"', "stands.0.troop.battleLine"],
    ['"note":""', "stands.0.troop.note"],
  ])("[troop.listed#invalid] rejects %s at %s", (field, path) => {
    expect(decodeJson(GameStateSchema, listedWith(field))).toEqual(invalidAt(path));
  });

  it("rejects a note with spaces at its ends and halfPoints over 20", () => {
    for (const field of ['"note":"Noble knights "', '"halfPoints":21']) {
      expect(decodeJson(GameStateSchema, listedWith(field))).toMatchObject({ ok: false });
    }
  });

  it("leaves the troop field out of a game without troops", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
    expect(newGame().stands[0]).not.toHaveProperty("troop");
  });
});

describe("stand.set-general", () => {
  it("[troop.command#json] decodes and encodes back the command", () => {
    const decoded = decodeJson(CommandSchema, SET_GENERAL_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(SET_GENERAL_JSON);
  });

  it("[troop.command#invalid] rejects a general that isn't a boolean at args.general", () => {
    const text = SET_GENERAL_JSON.replace('"general":false', '"general":1');

    expect(decodeJson(CommandSchema, text)).toEqual(invalidAt("args.general"));
  });

  it("[troop.set-general#toggle] makes A then B the general, then neither", () => {
    const s0 = twoKnights();

    const s1 = okState(applyCommand(s0, setGeneral(A, true)));
    const s2 = okState(applyCommand(s1, setGeneral(B, true)));
    const s3 = okState(applyCommand(s2, setGeneral(B, false)));

    expect(troopOf(s1, A)).toEqual(KNIGHTS_GENERAL);
    expect(troopOf(s1, B)).toEqual(KNIGHTS);
    expect(troopOf(s2, A)).toEqual(KNIGHTS);
    expect(troopOf(s2, A)).not.toHaveProperty("general");
    expect(troopOf(s2, B)).toEqual(KNIGHTS_GENERAL);
    expect(troopOf(s3, A)).toEqual(KNIGHTS);
    expect(troopOf(s3, B)).toEqual(KNIGHTS);
    expect(troopOf(s3, B)).not.toHaveProperty("general");
    expect(s3).toEqual(s0);
  });

  it("[troop.set-general#errors] fails with no-troop and stand-not-found", () => {
    expect(rejectedCode(newGame(), setGeneral(newGame().stands[0]?.id ?? "", true))).toBe(
      "no-troop",
    );
    expect(rejectedCode(newGame(), setGeneral(B, true))).toBe("stand-not-found");
  });

  it("changes nothing when the stand already is what it is set to", () => {
    const s0 = twoKnights();

    expect(okState(applyCommand(s0, setGeneral(A, false)))).toEqual(s0);
  });

  it("is undone in one step", () => {
    const store = createGameStore(twoKnights());

    expect(store.dispatch(setGeneral(A, true)).ok).toBe(true);
    expect(store.undo()).toBe(true);

    expect(store.getState()).toEqual(twoKnights());
    expect(store.undo()).toBe(false);
  });
});
