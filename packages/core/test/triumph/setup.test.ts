import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { contest, decided, higher } from "#/triumph/setup.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const SETUP_JSON =
  '{"step":"topography","armies":{"a":{"invasion":3,"maneuver":1,"topographies":["steppe"]},"b":{"invasion":1,"maneuver":2,"topographies":["arable","hilly"]}},"topography":{"rolls":[[2,4],[3,4]],"battlefield":"hilly"},"advantage":{"rolls":[]}}';
const CARD_PARTS =
  '"score":{"roll":[1,2],"chosen":2},"pieces":{"kinds":["steep-hill"],"large":0,"water":null},"card":{"number":1,"turned":false,"layout":[{"kind":"steep-hill","position":{"x":-440,"y":160},"facing":900,"size":{"type":"area","outline":"half-oval","width":120,"depth":80,"height":30}}]}';
const CARD_SETUP_JSON = SETUP_JSON.replace('"step":"topography"', '"step":"card"').replace(
  '"advantage":{"rolls":[]}}',
  `"advantage":{"rolls":[[5,2]]},${CARD_PARTS}}`,
);
const BATTLE_JSON =
  '"battle":{"advantage":"b","flankMarches":[],"lateCamps":[],"step":"first-camp"},';

function gameWith(setup: string): string {
  return DEFAULT_GAME_JSON.replace(/\}$/, `,"setup":${setup},"game":"triumph"}`);
}

/** The text with `from` replaced by `to`; fails the test if `from` is not in it. */
function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) {
    throw new Error(`${from} is not in the text`);
  }
  return text.replace(from, to);
}

function failure(text: string): { code: string; path: string } | undefined {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : { code: result.error.code, path: result.error.path };
}

function roundTrip(text: string): string {
  const decoded = decodeJson(GameStateSchema, text);
  if (!decoded.ok) {
    throw new Error(decoded.error.message);
  }
  return encodeJson(GameStateSchema, decoded.value);
}

describe("prep.state", () => {
  it("[prep.state#json] decodes a setup and encodes it back to the same text", () => {
    const text = gameWith(SETUP_JSON);
    expect(roundTrip(text)).toBe(text);
  });

  it("[prep.state#both] rejects a setup beside a deployment at setup", () => {
    const text = replaced(gameWith(SETUP_JSON), '"game"', `${BATTLE_JSON}"game"`);
    expect(failure(text)).toEqual({ code: "invalid-shape", path: "setup" });
  });

  it("leaves an unanswered field of an army as an absent key", () => {
    const text = gameWith(
      '{"step":"topography","armies":{"a":{},"b":{"maneuver":2}},"topography":{"rolls":[]},"advantage":{"rolls":[]}}',
    );
    const decoded = decodeJson(GameStateSchema, text);
    expect(decoded.ok && decoded.value.setup).toEqual({
      step: "topography",
      armies: { a: {}, b: { maneuver: 2 } },
      topography: { rolls: [] },
      advantage: { rolls: [] },
    });
    expect(decoded.ok && Object.keys(decoded.value.setup?.armies.a ?? { none: 1 })).toEqual([]);
    expect(roundTrip(text)).toBe(text);
  });

  it("stores no score: a field named so is refused", () => {
    const text = replaced(
      gameWith(SETUP_JSON),
      "[[2,4],[3,4]]",
      '[{"dice":[2,4],"scores":{"a":5,"b":5}}]',
    );
    expect(failure(text)?.path).toMatch(/^setup\.topography\.rolls\.0/);
  });
});

describe("prep.fields", () => {
  it("[prep.fields#card] decodes a setup at its last step and encodes it back to the same text", () => {
    const text = gameWith(CARD_SETUP_JSON);
    expect(roundTrip(text)).toBe(text);
  });

  it.each([
    ['"invasion":3', '"invasion":5', "setup.armies.a.invasion"],
    ['"topographies":["steppe"]', '"topographies":[]', "setup.armies.a.topographies"],
    ['"rolls":[[2,4],[3,4]]', '"rolls":[[0,4],[3,4]]', "setup.topography.rolls.0"],
    ['"chosen":2', '"chosen":13', "setup.score.chosen"],
    ['"kinds":["steep-hill"]', '"kinds":["volcano"]', "setup.pieces.kinds.0"],
    ['"number":1', '"number":37', "setup.card.number"],
  ])("[prep.fields#invalid] rejects %s replaced by %s at %s", (from, to, path) => {
    expect(failure(replaced(gameWith(CARD_SETUP_JSON), from, to))).toEqual({
      code: "invalid-shape",
      path: expect.stringMatching(new RegExp(`^${path.replaceAll(".", "\\.")}`)),
    });
  });

  it("accepts pieces without a kind, a card not laid out and no chosen score", () => {
    const text = replaced(
      replaced(replaced(gameWith(CARD_SETUP_JSON), '"steep-hill"]', "null]"), ',"chosen":2', ""),
      /"layout":\[.*\]\}\}/.exec(CARD_SETUP_JSON)?.[0] ?? "",
      '"layout":null}}',
    );
    expect(roundTrip(text)).toBe(text);
  });
});

describe("prep.steps", () => {
  it.each([
    [
      "advantage after a tied topography roll",
      replaced(
        replaced(SETUP_JSON, '"step":"topography"', '"step":"advantage"'),
        "[[2,4],[3,4]]",
        "[[2,4]]",
      ),
    ],
    [
      "score without an advantage roll",
      replaced(SETUP_JSON, '"step":"topography"', '"step":"score"'),
    ],
    ["card without a score", replaced(CARD_SETUP_JSON, '"score":{"roll":[1,2],"chosen":2},', "")],
  ])("[prep.steps#missing] rejects %s at setup.step", (_case, setup) => {
    expect(failure(gameWith(setup))).toEqual({ code: "invalid-shape", path: "setup.step" });
  });

  it.each([
    [
      "advantage with an army unanswered",
      replaced(
        replaced(SETUP_JSON, '"step":"topography"', '"step":"advantage"'),
        '"maneuver":1,',
        "",
      ),
    ],
    [
      "advantage without a topography roll",
      replaced(
        replaced(SETUP_JSON, '"step":"topography"', '"step":"advantage"'),
        "[[2,4],[3,4]]",
        "[]",
      ),
    ],
    [
      "score after a tied advantage roll",
      replaced(
        replaced(SETUP_JSON, '"step":"topography"', '"step":"score"'),
        '"advantage":{"rolls":[]}',
        '"advantage":{"rolls":[[2,1]]}',
      ),
    ],
    [
      "card without pieces",
      replaced(CARD_SETUP_JSON, '"pieces":{"kinds":["steep-hill"],"large":0,"water":null},', ""),
    ],
  ])("rejects %s at setup.step", (_case, setup) => {
    expect(failure(gameWith(setup))).toEqual({ code: "invalid-shape", path: "setup.step" });
  });

  it("accepts a topography step with unanswered armies and no rolls", () => {
    const text = gameWith(
      '{"step":"topography","armies":{"a":{},"b":{}},"topography":{"rolls":[]},"advantage":{"rolls":[]}}',
    );
    expect(roundTrip(text)).toBe(text);
  });
});

describe("contests", () => {
  it("adds each rating to its die and finds the higher score or a tie", () => {
    const tie = contest([2, 4], { a: 3, b: 1 });
    const won = contest([3, 4], { a: 3, b: 1 });
    expect(won).toEqual({ dice: [3, 4], scores: { a: 6, b: 5 } });
    expect(higher(tie)).toBeNull();
    expect(higher(won)).toBe("a");
    expect(decided([tie, won])).toBe(won);
    expect(decided([won, tie])).toBeNull();
    expect(decided([])).toBeNull();
  });
});
