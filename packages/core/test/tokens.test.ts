import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Stand } from "#/model/game-state.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import {
  MAX_TOKEN_COUNT,
  sumTokens,
  TOKEN_KINDS,
  tokenCount,
  withToken,
  withWounds,
} from "#/model/tokens.ts";
import type { Unit } from "#/model/unit.ts";
import { newGame } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const STAND_IDS = '"standIds":["V1StGXR8_Z5jdHi6B-myT"]';
const TOKENS = '[{"kind":"activated","count":1},{"kind":"pinned","count":3}]';

/** The default-game JSON with `from` replaced by `to`; fails if `from` is not in it. */
function defaultGameWith(from: string, to: string): string {
  if (!DEFAULT_GAME_JSON.includes(from)) {
    throw new Error(`${from} is not in the default game`);
  }
  return DEFAULT_GAME_JSON.replace(from, to);
}

function withUnitTokens(tokens: string): string {
  return defaultGameWith(STAND_IDS, `${STAND_IDS},"tokens":${tokens}`);
}

function withStandWounds(wounds: string): string {
  return defaultGameWith('"facing":0}', `"facing":0,"wounds":${wounds}}`);
}

function roundTrip(text: string): string {
  const decoded = decodeJson(GameStateSchema, text);
  if (!decoded.ok) {
    throw new Error(`expected a game state, got ${decoded.error.path}`);
  }
  return encodeJson(GameStateSchema, decoded.value);
}

function decodeError(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : result.error;
}

const UNIT: Unit = {
  id: "U1nitXq8_Pw3rTz-k7Ld5",
  name: "Unit 1",
  formation: { type: "skirmish", chain: 25, spread: 229 },
  standIds: ["V1StGXR8_Z5jdHi6B-myT"],
};
const STAND: Stand = {
  id: "V1StGXR8_Z5jdHi6B-myT",
  base: { shape: "rect", width: 25, depth: 25 },
  position: { x: 0, y: 0 },
  facing: 0,
};

describe("tokens in the game state", () => {
  it("[token.unit-tokens#json] a unit with tokens encodes back to the same text", () => {
    const text = withUnitTokens(TOKENS);
    expect(roundTrip(text)).toBe(text);
  });

  it.each([
    ["[]", "units.0.tokens"],
    ['[{"kind":"pinned","count":0}]', "units.0.tokens.0.count"],
    ['[{"kind":"pinned","count":100}]', "units.0.tokens.0.count"],
    ['[{"kind":"stunned","count":1}]', "units.0.tokens.0.kind"],
    ['[{"kind":"pinned","count":1},{"kind":"activated","count":1}]', "units.0.tokens.1"],
    ['[{"kind":"pinned","count":1},{"kind":"pinned","count":2}]', "units.0.tokens.1"],
  ])("[token.unit-tokens#invalid] rejects %s at %s", (tokens, path) => {
    expect(decodeError(withUnitTokens(tokens))).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });

  it("[token.wounds#json] a stand with wounds encodes back to the same text", () => {
    const text = withStandWounds("2");
    expect(text).toContain('"facing":0,"wounds":2}');
    expect(roundTrip(text)).toBe(text);
  });

  it.each(["0", "100", "1.5"])("[token.wounds#invalid] rejects wounds %s", (wounds) => {
    expect(decodeError(withStandWounds(wounds))).toEqual({
      code: "invalid-shape",
      path: "stands.0.wounds",
      message: expect.stringMatching(/./),
    });
  });

  it("[token.optional#example] the default game has no tokens or wounds fields", () => {
    const game = newGame();
    const text = encodeJson(GameStateSchema, game);
    expect(text).toBe(DEFAULT_GAME_JSON);
    expect(text).not.toMatch(/tokens|wounds/);
    expect(game.units[0]).not.toHaveProperty("tokens");
    expect(game.stands[0]).not.toHaveProperty("wounds");
  });
});

describe("token helpers", () => {
  it("lists the kinds in catalogue order", () => {
    expect(TOKEN_KINDS).toHaveLength(16);
    expect(TOKEN_KINDS[0]).toBe("activated");
    expect(TOKEN_KINDS[11]).toBe("objective");
    expect(TOKEN_KINDS[15]).toBe("moved");
  });

  it("withToken keeps catalogue order and tokenCount reads it back", () => {
    const unit = withToken(withToken(UNIT, "pinned", 2), "activated", 1);
    expect(unit.tokens).toEqual([
      { kind: "activated", count: 1 },
      { kind: "pinned", count: 2 },
    ]);
    expect(tokenCount(unit, "pinned")).toBe(2);
    expect(tokenCount(unit, "shaken")).toBe(0);
    expect(withToken(unit, "pinned", 5).tokens).toEqual([
      { kind: "activated", count: 1 },
      { kind: "pinned", count: 5 },
    ]);
  });

  it("withToken deletes the tokens key when the last kind goes to 0", () => {
    const unit = withToken(withToken(UNIT, "pinned", 2), "pinned", 0);
    expect(unit).not.toHaveProperty("tokens");
    expect(unit).toEqual(UNIT);
    expect(withToken(UNIT, "shaken", 0)).toEqual(UNIT);
  });

  it("withWounds sets wounds and deletes the key at 0", () => {
    expect(withWounds(STAND, 3)).toEqual({ ...STAND, wounds: 3 });
    const healed = withWounds(withWounds(STAND, 3), 0);
    expect(healed).not.toHaveProperty("wounds");
    expect(healed).toEqual(STAND);
  });

  it("sumTokens adds counts per kind in catalogue order, capped at 99", () => {
    const a = withToken(withToken(UNIT, "pinned", 60), "shaken", 1);
    const b = withToken(withToken(UNIT, "pinned", 50), "activated", 2);
    expect(sumTokens([a, b, UNIT])).toEqual([
      { kind: "activated", count: 2 },
      { kind: "pinned", count: MAX_TOKEN_COUNT },
      { kind: "shaken", count: 1 },
    ]);
    expect(sumTokens([UNIT])).toEqual([]);
  });
});
