import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "../src/codec.ts";
import { CommandSchema } from "../src/commands/command.ts";
import { GameStateSchema } from "../src/model/game-state.ts";
import { createNewGame } from "../src/new-game.ts";

const FIXED_ID = "V1StGXR8_Z5jdHi6B-myT";
const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}';

function newGame() {
  return createNewGame({ newId: () => FIXED_ID });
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
    const text = `{"table":{"width":1829,"depth":1219},"stands":[${stand},${stand.replace('"x":0', '"x":100')}]}`;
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
    const broken = { ...newGame(), table: { width: 1829, depth: 0 } };
    expect(() => encodeJson(GameStateSchema, broken)).toThrow();
  });
});

describe("bases", () => {
  it("[state.bases#shapes] decodes round and oval bases and encodes them back to the same text", () => {
    const text =
      '{"table":{"width":1829,"depth":1219},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"round","diameter":32},"position":{"x":0,"y":0},"facing":0},{"id":"BBBBBBBBBBBBBBBBBBBBB","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":0},"facing":900}]}';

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
      table: { depth: 1219, width: 1829 },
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
