import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { CommandSchema } from "#/commands/command.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { NEW_GAME_STAND_ID as FIXED_ID, newGame } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const HILL_ID = "H1llXq8_Pw3rTz-k7Ld5A";
const HILL = `{"id":"${HILL_ID}","kind":"hill","position":{"x":-300,"y":150},"facing":450,"size":{"type":"area","outline":"oval","width":305,"depth":203,"height":38}}`;
const SECOND_UNIT =
  '{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Unit 2","formation":{"type":"close-order","files":1},"standIds":[]}';

/** The default-game JSON with `from` replaced by `to`; fails the test if `from` is not in it. */
function defaultGameWith(from: string, to: string): string {
  if (!DEFAULT_GAME_JSON.includes(from)) {
    throw new Error(`${from} is not in the default game`);
  }
  return DEFAULT_GAME_JSON.replace(from, to);
}

/** The default-game JSON with a second unit appended to `units`. */
function withSecondUnit(unit: string): string {
  return DEFAULT_GAME_JSON.replace('}],"rolls"', `},${unit}],"rolls"`);
}

/** The error decoding the text as a game state gives, or undefined if it decodes. */
function decodeError(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : result.error;
}

describe("game state codec", () => {
  it("[state.model#example] encodes the default game as the exact JSON text", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
  });

  it("[state.model#example] decodes that text back to the default game", () => {
    expect(decodeJson(GameStateSchema, DEFAULT_GAME_JSON)).toEqual({ ok: true, value: newGame() });
  });

  it("[state.mat-default#missing] decodes a state without a mat with Grass and encodes the mat", () => {
    const decoded = decodeJson(GameStateSchema, defaultGameWith(',"mat":"grass"', ""));
    if (!decoded.ok) {
      throw new Error(`expected a game state, got ${decoded.error.code}`);
    }

    expect(decoded.value.table.mat).toBe("grass");
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(DEFAULT_GAME_JSON);
  });

  it("[terrain.default#missing] decodes a state without terrain with none and encodes it", () => {
    const decoded = decodeJson(GameStateSchema, defaultGameWith('"terrain":[],', ""));
    if (!decoded.ok) {
      throw new Error(`expected a game state, got ${decoded.error.code}`);
    }

    expect(decoded.value.terrain).toEqual([]);
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(DEFAULT_GAME_JSON);
  });

  it("decodes and encodes a state holding a terrain piece", () => {
    const text = defaultGameWith('"terrain":[]', `"terrain":[${HILL}]`);
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(decoded.value.terrain.map(({ kind }) => kind)).toEqual(["hill"]);
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it.each([
    ["stand", FIXED_ID, "stands.0.id"],
    ["unit", "U1nitXq8_Pw3rTz-k7Ld5", "units.0.id"],
  ])("rejects a terrain piece sharing its ID with a %s", (_, id, path) => {
    const text = defaultGameWith('"terrain":[]', `"terrain":[${HILL.replace(HILL_ID, id)}]`);
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });

  it("rejects a terrain piece at its path in the state", () => {
    const text = defaultGameWith(
      '"terrain":[]',
      `"terrain":[${HILL.replace('"hill"', '"volcano"')}]`,
    );
    expect(decodeError(text)?.path).toBe("terrain.0.kind");
  });

  it("[state.model#extra-field] rejects an unknown top-level field at its path", () => {
    const text = DEFAULT_GAME_JSON.replace(/\}$/, ',"turn":1}');
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "turn",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.model#unknown-shape] rejects an unknown base shape at stands.0.base.shape", () => {
    const text = DEFAULT_GAME_JSON.replace(
      '{"shape":"rect","width":25,"depth":25}',
      '{"shape":"hex","width":25}',
    );
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.0.base.shape",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.model#facing-range] rejects a facing of 3600 at stands.0.facing", () => {
    const text = DEFAULT_GAME_JSON.replace('"facing":0', '"facing":3600');
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.0.facing",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.model#duplicate-id] rejects a repeated stand ID at stands.1.id", () => {
    const stand = `{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}`;
    const unit = (id: string) =>
      `{"id":"${id}","name":"Unit","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA"]}`;
    const text = `{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[${stand},${stand.replace('"x":0', '"x":100')}],"units":[${unit("UUUUUUUUUUUUUUUUUUUU1")},${unit("UUUUUUUUUUUUUUUUUUUU2")}]}`;
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.1.id",
      message: expect.stringMatching(/./),
    });
  });

  it("names the root with an empty path", () => {
    expect(decodeError("null")).toEqual({
      code: "invalid-shape",
      path: "",
      message: expect.stringMatching(/./),
    });
  });

  it("names a nested unknown field with its full path", () => {
    const text = DEFAULT_GAME_JSON.replace('"x":0,"y":0', '"x":0,"y":0,"z":0');
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.0.position.z",
      message: expect.stringMatching(/./),
    });
  });

  it("throws when encoding a value that does not match the schema", () => {
    const broken = { ...newGame(), table: { width: 1829, depth: 0, mat: "grass" as const } };
    expect(() => encodeJson(GameStateSchema, broken)).toThrow();
  });
});

describe("units in the game state", () => {
  it.each([
    ["an empty name", '"name":""', "units.0.name"],
    ["a leading space", '"name":" Unit 1"', "units.0.name"],
    ["a 41-character name", `"name":"${"x".repeat(41)}"`, "units.0.name"],
    ["no files", '"formation":{"type":"close-order","files":0}', "units.0.formation.files"],
    [
      "a spread below the chain",
      '"formation":{"type":"skirmish","chain":50,"spread":40}',
      "units.0.formation.spread",
    ],
  ])("[state.unit-shape#fields] rejects %s at %s", (_label, field, path) => {
    const original = field.startsWith('"name"')
      ? '"name":"Unit 1"'
      : '"formation":{"type":"skirmish","chain":25,"spread":229}';
    expect(decodeError(defaultGameWith(original, field))?.path).toBe(path);
  });

  it("accepts a 40-character name and spread equal to the chain", () => {
    const text = defaultGameWith('"name":"Unit 1"', `"name":"${"x".repeat(40)}"`).replace(
      '"chain":25,"spread":229',
      '"chain":50,"spread":50',
    );
    expect(decodeError(text)).toBeUndefined();
  });

  it("[state.unit-shape#empty] rejects a unit with no stands at units.1.standIds", () => {
    expect(decodeError(withSecondUnit(SECOND_UNIT))).toEqual({
      code: "invalid-shape",
      path: "units.1.standIds",
      message: expect.stringMatching(/./),
    });
  });

  it("rejects a state without units at units", () => {
    const text = DEFAULT_GAME_JSON.replace(/,"units":.*\}$/, ',"rolls":[]}');
    expect(decodeError(text)?.path).toBe("units");
  });

  it("[state.membership#id-clash] rejects a unit ID used by a stand at units.0.id", () => {
    const text = defaultGameWith('"id":"U1nitXq8_Pw3rTz-k7Ld5"', `"id":"${FIXED_ID}"`);
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "units.0.id",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.membership#orphan] rejects a stand in no unit at stands.0.id", () => {
    const text = DEFAULT_GAME_JSON.replace(/"units":.*\}$/, '"units":[],"rolls":[]}');
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.0.id",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.membership#two-units] rejects a stand in two units at units.1.standIds.0", () => {
    const unit = SECOND_UNIT.replace('"standIds":[]', `"standIds":["${FIXED_ID}"]`);
    expect(decodeError(withSecondUnit(unit))).toEqual({
      code: "invalid-shape",
      path: "units.1.standIds.0",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.membership#unknown-stand] rejects an unknown stand at units.0.standIds.1", () => {
    const text = defaultGameWith(
      `"standIds":["${FIXED_ID}"]`,
      `"standIds":["${FIXED_ID}","CCCCCCCCCCCCCCCCCCCCC"]`,
    );
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "units.0.standIds.1",
      message: expect.stringMatching(/./),
    });
  });

  it("rejects two units with the same ID at the later one", () => {
    const unit = SECOND_UNIT.replace("BBBBBBBBBBBBBBBBBBBBB", "U1nitXq8_Pw3rTz-k7Ld5").replace(
      '"standIds":[]',
      `"standIds":["${FIXED_ID}"]`,
    );
    expect(decodeError(withSecondUnit(unit))?.path).toBe("units.1.id");
  });
});

describe("bases", () => {
  it("[state.bases#shapes] decodes round and oval bases and encodes them back to the same text", () => {
    const text =
      '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"round","diameter":32},"position":{"x":0,"y":0},"facing":0},{"id":"BBBBBBBBBBBBBBBBBBBBB","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":0},"facing":900}],"units":[{"id":"UUUUUUUUUUUUUUUUUUUUU","name":"Unit","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA","BBBBBBBBBBBBBBBBBBBBB"]}],"rolls":[]}';

    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }

    expect(decoded.value.stands[0]?.base).toEqual({ shape: "round", diameter: 32 });
    expect(decoded.value.stands[1]?.base).toEqual({ shape: "oval", width: 35, depth: 60 });
    expect(decoded.value.stands[1]?.facing).toBe(900);
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it("[state.bases#round-extra] rejects a width on a round base at stands.0.base.width", () => {
    const text = DEFAULT_GAME_JSON.replace(
      '{"shape":"rect","width":25,"depth":25}',
      '{"shape":"round","diameter":25,"width":25}',
    );
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path: "stands.0.base.width",
      message: expect.stringMatching(/./),
    });
  });

  it.each([
    ['{"shape":"round","diameter":0}', "stands.0.base.diameter"],
    ['{"shape":"oval","width":35}', "stands.0.base.depth"],
    ['{"shape":"oval","width":35,"depth":2.5}', "stands.0.base.depth"],
  ])("rejects the base %s at %s", (base, path) => {
    const text = DEFAULT_GAME_JSON.replace('{"shape":"rect","width":25,"depth":25}', base);
    expect(decodeError(text)?.path).toBe(path);
  });
});

describe("decodeJson never throws", () => {
  const samples = [
    "",
    " ",
    "{",
    "}",
    "[",
    "undefined",
    "NaN",
    "Infinity",
    "1e999",
    "-0",
    '"\\ud800"',
    "true",
    "[]",
    "{}",
    '{"__proto__":{"polluted":true}}',
    '{"constructor":{"prototype":{}}}',
    "[".repeat(100_000),
    `${"[".repeat(10_000)}${"]".repeat(10_000)}`,
    `${'{"a":'.repeat(10_000)}1${"}".repeat(10_000)}`,
    DEFAULT_GAME_JSON.slice(0, -1),
    DEFAULT_GAME_JSON.replace("1829", "1e999"),
    DEFAULT_GAME_JSON.replace("1829", "-1829"),
  ];

  it.each(samples.map((text) => [text.slice(0, 40), text]))("for %j", (_label, text) => {
    expect(() => decodeJson(GameStateSchema, text)).not.toThrow();
    expect(() => decodeJson(CommandSchema, text)).not.toThrow();
    expect(decodeJson(GameStateSchema, text).ok).toBe(false);
  });

  it("for every prefix of a valid document", () => {
    for (let end = 0; end < DEFAULT_GAME_JSON.length; end++) {
      const result = decodeJson(GameStateSchema, DEFAULT_GAME_JSON.slice(0, end));
      expect(result.ok).toBe(false);
    }
  });

  it("for arbitrary character soup", () => {
    const alphabet = '{}[]":,0123456789-.eE truefalsnul\\';
    let seed = 1;
    const next = () => {
      seed = (seed * 48271) % 2147483647;
      return seed;
    };
    for (let i = 0; i < 2000; i++) {
      const length = next() % 40;
      const text = Array.from({ length }, () => alphabet[next() % alphabet.length]).join("");
      expect(() => decodeJson(CommandSchema, text)).not.toThrow();
    }
  });

  it("does not pollute Object.prototype", () => {
    decodeJson(GameStateSchema, '{"__proto__":{"polluted":true}}');
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
  });
});

describe("canonical encoding", () => {
  it("[state.canonical#key-order] encodes equal states identically whatever their key order", () => {
    const modelOrder = newGame();
    const reversed = {
      stands: [
        {
          facing: 0,
          position: { y: 0, x: 0 },
          base: { depth: 25, width: 25, shape: "rect" as const },
          id: FIXED_ID,
        },
      ],
      table: { mat: "grass" as const, depth: 1219, width: 1829 },
      units: [
        {
          standIds: [FIXED_ID],
          formation: { spread: 229, chain: 25, type: "skirmish" as const },
          name: "Unit 1",
          id: "U1nitXq8_Pw3rTz-k7Ld5",
        },
      ],
    };

    const fromModelOrder = encodeJson(GameStateSchema, modelOrder);
    const fromReversed = encodeJson(GameStateSchema, reversed);

    expect(fromReversed).toBe(fromModelOrder);
    expect(fromModelOrder).toBe(DEFAULT_GAME_JSON);
  });

  it("[state.canonical#command] lists type before args, standId before to, and x before y", () => {
    const standId = FIXED_ID;
    const type = "stand.move" as const;
    const command = { args: { to: { y: -200, x: 300 }, standId }, type };

    const text = encodeJson(CommandSchema, command);

    expect(text.indexOf('"type"')).toBeLessThan(text.indexOf('"args"'));
    expect(text.indexOf('"standId"')).toBeLessThan(text.indexOf('"to"'));
    expect(text.indexOf('"x"')).toBeLessThan(text.indexOf('"y"'));
    expect(text).toBe(
      '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}',
    );
  });

  it("writes negative zero as 0", () => {
    const command = {
      type: "stand.move" as const,
      args: { standId: FIXED_ID, to: { x: -0, y: 5 } },
    };
    expect(encodeJson(CommandSchema, command)).toContain('"to":{"x":0,"y":5}');
  });
});
