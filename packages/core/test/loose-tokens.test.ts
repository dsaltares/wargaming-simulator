import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import type { Base } from "#/model/base.ts";
import { GameStateSchema, idsInUse } from "#/model/game-state.ts";
import {
  AREA_KINDS,
  coveredStandIds,
  coveringTokens,
  LOOSE_KINDS,
  type LooseKind,
  type LooseToken,
  LooseTokenSchema,
  looseFootprint,
  withLooseTokens,
} from "#/model/loose-tokens.ts";
import { NEW_GAME_STAND_ID, NEW_GAME_UNIT_ID, newGame, standAt, tableWith } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const OBJECTIVE_ID = "L1ooseXq8_Pw3rTz-k7L5";
const OBJECTIVE_JSON = `{"id":"${OBJECTIVE_ID}","kind":"objective","position":{"x":-300,"y":150},"number":2}`;

/** The default-game JSON with `looseTokens` set to the given list text, after `rolls`. */
function gameWithLooseTokens(list: string): string {
  return DEFAULT_GAME_JSON.replace(/\}$/, `,"looseTokens":${list}}`);
}

function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) {
    throw new Error(`${from} is not in ${text}`);
  }
  return text.replace(from, to);
}

describe("loose token codec", () => {
  it("[loose.token#json] decodes a numbered objective and encodes it back to the same text", () => {
    const decoded = decodeJson(LooseTokenSchema, OBJECTIVE_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value).toEqual({
      id: OBJECTIVE_ID,
      kind: "objective",
      position: { x: -300, y: 150 },
      number: 2,
    });
    expect(encodeJson(LooseTokenSchema, decoded.value)).toBe(OBJECTIVE_JSON);
  });

  it.each([
    ['"number":2', '"number":0', "number"],
    ['"number":2', '"number":100', "number"],
    ['"kind":"objective"', '"kind":"crater"', "kind"],
    ['"x":-300', '"x":-300.5', "position.x"],
  ])("[loose.token#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    const result = decodeJson(LooseTokenSchema, replaced(OBJECTIVE_JSON, from, to));
    expect(result).toEqual({
      ok: false,
      error: { code: "invalid-shape", path, message: expect.stringMatching(/./) },
    });
  });
});

describe("game state loose tokens", () => {
  it("[loose.state#json] decodes a game with a loose token and encodes it back exactly", () => {
    const text = gameWithLooseTokens(`[${OBJECTIVE_JSON}]`);
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value.looseTokens?.map(({ id }) => id)).toEqual([OBJECTIVE_ID]);
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it.each([
    ["an empty list", "[]", "looseTokens"],
    [
      "a token with the stand's ID",
      `[${replaced(OBJECTIVE_JSON, OBJECTIVE_ID, NEW_GAME_STAND_ID)}]`,
      "looseTokens.0.id",
    ],
  ])("[loose.state#invalid] rejects %s", (_, list, path) => {
    expect(decodeJson(GameStateSchema, gameWithLooseTokens(list))).toEqual({
      ok: false,
      error: { code: "invalid-shape", path, message: expect.stringMatching(/./) },
    });
  });

  it("[loose.state#none] encodes a new game exactly as state.model#example, without looseTokens", () => {
    expect(encodeJson(GameStateSchema, newGame())).toBe(DEFAULT_GAME_JSON);
  });

  it("rejects a token sharing its ID with another loose token at the later one", () => {
    const list = `[${OBJECTIVE_JSON},${replaced(OBJECTIVE_JSON, '"x":-300', '"x":0')}]`;
    const result = decodeJson(GameStateSchema, gameWithLooseTokens(list));
    expect(result.ok ? undefined : result.error.path).toBe("looseTokens.1.id");
  });

  it("removes the field for an empty list, so the state equals a decoded one", () => {
    const token: LooseToken = { id: OBJECTIVE_ID, kind: "marker", position: { x: 0, y: 0 } };
    const withOne = withLooseTokens(newGame(), [token]);
    expect(withOne.looseTokens).toEqual([token]);

    const emptied = withLooseTokens(withOne, []);
    expect(emptied).not.toHaveProperty("looseTokens");
    expect(emptied).toEqual(newGame());
  });

  it("lists stand, unit, terrain and loose token IDs as in use", () => {
    const token: LooseToken = { id: OBJECTIVE_ID, kind: "marker", position: { x: 0, y: 0 } };
    const ids = idsInUse(withLooseTokens(newGame(), [token]));
    expect([...ids].sort()).toEqual([OBJECTIVE_ID, NEW_GAME_UNIT_ID, NEW_GAME_STAND_ID].sort());
  });
});

describe("loose token kinds", () => {
  it("lists the eight kinds in loose catalogue order, six of them area kinds", () => {
    expect(LOOSE_KINDS).toEqual([
      "objective",
      "marker",
      "blast",
      "fire",
      "smoke",
      "spell",
      "poison",
      "rubble",
    ]);
    expect([...AREA_KINDS].sort()).toEqual(
      ["blast", "fire", "smoke", "spell", "poison", "rubble"].sort(),
    );
  });
});

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "CoverAXXXXXXXXXXXXXXX";
const B = "CoverBXXXXXXXXXXXXXXX";
const C = "CoverCXXXXXXXXXXXXXXX";
const X = "CoverXXXXXXXXXXXXXXXX";

/** The game of `loose.cover#blast`, with `X` of the given kind. */
function coverGame(kind: LooseKind) {
  const game = tableWith(
    standAt(A, SQUARE_25, 30, 0),
    standAt(B, SQUARE_25, 0, 32.5),
    standAt(C, SQUARE_25, -31, -31),
  );
  return withLooseTokens(game, [{ id: X, kind, position: { x: 0, y: 0 } }]);
}

describe("loose token coverage", () => {
  it("[loose.cover#blast] covers the overlapped stand, not the touching or near ones", () => {
    const game = coverGame("blast");
    expect([...coveredStandIds(game)]).toEqual([A]);
    const [a, b, c] = game.stands;
    if (a === undefined || b === undefined || c === undefined) {
      throw new Error("expected three stands");
    }
    expect(coveringTokens(game, a).map(({ id }) => id)).toEqual([X]);
    expect(coveringTokens(game, b)).toEqual([]);
    expect(coveringTokens(game, c)).toEqual([]);
  });

  it("[loose.cover#objective] covers no stand with an objective", () => {
    expect([...coveredStandIds(coverGame("objective"))]).toEqual([]);
  });

  it("covers nothing with a marker", () => {
    expect([...coveredStandIds(coverGame("marker"))]).toEqual([]);
  });

  it("lists the area tokens covering a stand in looseTokens order", () => {
    const game = withLooseTokens(coverGame("blast"), [
      { id: "Smoke1XXXXXXXXXXXXXXX", kind: "smoke", position: { x: 40, y: 0 } },
      { id: X, kind: "fire", position: { x: 20, y: 0 } },
    ]);
    const [a] = game.stands;
    if (a === undefined) {
      throw new Error("expected a stand");
    }
    expect(coveringTokens(game, a).map(({ kind }) => kind)).toEqual(["smoke", "fire"]);
  });

  it("gives a token a circle footprint 40 mm across at its position", () => {
    const token: LooseToken = { id: X, kind: "blast", position: { x: 5, y: -7 } };
    expect(looseFootprint(token)).toEqual({ kind: "circle", centre: { x: 5, y: -7 }, r: 20 });
  });

  it("covers nothing in a game without loose tokens", () => {
    expect(coveredStandIds(newGame()).size).toBe(0);
  });
});
