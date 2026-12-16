import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { DICE, type DieKind, type Roll, RollSchema } from "#/model/dice.ts";
import { GameStateSchema } from "#/model/game-state.ts";
import { createNewGame } from "#/new-game.ts";
import { newGame } from "./fixtures.ts";

const EXAMPLE_ROLL =
  '{"dice":[{"kind":"d6","face":4},{"kind":"scatter","face":2,"heading":1350}],"target":4,"reroll":null}';
const DEFAULT_GAME_JSON = encodeJson(GameStateSchema, newGame());

/** The default-game JSON with `rolls` set to the given roll texts. */
function gameWithRolls(...rolls: string[]): string {
  return DEFAULT_GAME_JSON.replace('"rolls":[]', `"rolls":[${rolls.join(",")}]`);
}

function decodeError(text: string) {
  const result = decodeJson(GameStateSchema, text);
  return result.ok ? undefined : result.error;
}

function invalidShapeAt(path: string) {
  return { code: "invalid-shape", path, message: expect.stringMatching(/./) };
}

function d6Roll(faces: number[], reroll: Roll["reroll"]): Roll {
  return { dice: faces.map((face) => ({ kind: "d6", face })), target: 4, reroll };
}

describe("dice.kinds", () => {
  const kinds: DieKind[] = ["d6", "d3", "artillery", "scatter"];

  it("[dice.kinds#labels] labels faces 5 and 6 of each die", () => {
    expect(kinds.map((kind) => DICE[kind].labels[4])).toEqual(["5", "3", "10", "Arrow"]);
    expect(kinds.map((kind) => DICE[kind].labels[5])).toEqual(["6", "3", "Misfire", "Hit!"]);
  });

  it("names every die and labels all six faces", () => {
    expect(kinds.map((kind) => DICE[kind].name)).toEqual(["D6", "D3", "Artillery", "Scatter"]);
    expect(DICE.d6.labels).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(DICE.d3.labels).toEqual(["1", "1", "2", "2", "3", "3"]);
    expect(DICE.artillery.labels).toEqual(["2", "4", "6", "8", "10", "Misfire"]);
    expect(DICE.scatter.labels).toEqual(["Hit!", "Arrow", "Arrow", "Arrow", "Arrow", "Hit!"]);
  });

  it("gives a D6 its face and a D3 its label as values, and the others none", () => {
    const faces = [1, 2, 3, 4, 5, 6];
    expect(faces.map((face) => DICE.d6.value(face))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(faces.map((face) => DICE.d3.value(face))).toEqual([1, 1, 2, 2, 3, 3]);
    expect(faces.map((face) => DICE.artillery.value(face))).toEqual(Array(6).fill(undefined));
    expect(faces.map((face) => DICE.scatter.value(face))).toEqual(Array(6).fill(undefined));
  });
});

describe("dice.roll-shape", () => {
  it("[dice.roll-shape#example] encodes the example roll as the exact JSON text", () => {
    const roll: Roll = {
      dice: [
        { kind: "d6", face: 4 },
        { kind: "scatter", face: 2, heading: 1350 },
      ],
      target: 4,
      reroll: null,
    };
    expect(encodeJson(RollSchema, roll)).toBe(EXAMPLE_ROLL);
    expect(decodeJson(RollSchema, EXAMPLE_ROLL)).toEqual({ ok: true, value: roll });
  });

  it("[dice.roll-shape#heading] rejects a heading on a D6 at rolls.0.dice.0.heading", () => {
    const roll = EXAMPLE_ROLL.replace('"face":4}', '"face":4,"heading":10}');
    expect(decodeError(gameWithRolls(roll))).toEqual(invalidShapeAt("rolls.0.dice.0.heading"));
  });

  it("[dice.roll-shape#heading] rejects a Scatter die without a heading at rolls.0.dice.1.heading", () => {
    const roll = EXAMPLE_ROLL.replace(',"heading":1350', "");
    expect(decodeError(gameWithRolls(roll))).toEqual(invalidShapeAt("rolls.0.dice.1.heading"));
  });

  it("[dice.roll-shape#limits] rejects 51 dice at rolls.0.dice", () => {
    const dice = Array(51).fill('{"kind":"d6","face":1}').join(",");
    const roll = `{"dice":[${dice}],"target":null,"reroll":null}`;
    expect(decodeError(gameWithRolls(roll))).toEqual(invalidShapeAt("rolls.0.dice"));
  });

  it("[dice.roll-shape#limits] rejects a D6 showing 7 at rolls.0.dice.0.face", () => {
    const roll = '{"dice":[{"kind":"d6","face":7}],"target":null,"reroll":null}';
    expect(decodeError(gameWithRolls(roll))).toEqual(invalidShapeAt("rolls.0.dice.0.face"));
  });

  it("accepts 50 dice and rejects none, a target of 1 and a heading of 3600", () => {
    const fifty = Array(50).fill('{"kind":"d6","face":1}').join(",");
    expect(decodeError(gameWithRolls(`{"dice":[${fifty}],"target":6,"reroll":null}`))).toBe(
      undefined,
    );
    const none = '{"dice":[],"target":null,"reroll":null}';
    expect(decodeError(gameWithRolls(none))?.path).toBe("rolls.0.dice");
    const lowTarget = EXAMPLE_ROLL.replace('"target":4', '"target":1');
    expect(decodeError(gameWithRolls(lowTarget))?.path).toBe("rolls.0.target");
    const farHeading = EXAMPLE_ROLL.replace('"heading":1350', '"heading":3600');
    expect(decodeError(gameWithRolls(farHeading))?.path).toBe("rolls.0.dice.1.heading");
  });

  it("accepts reroll indices that ascend and point at D6s", () => {
    const roll = d6Roll([5, 4, 3], { which: "failed", indices: [0, 2] });
    expect(RollSchema.safeParse(roll).success).toBe(true);
  });

  it.each([
    ["repeated", [1, 1], "reroll.indices.1"],
    ["descending", [2, 0], "reroll.indices.1"],
    ["past the last die", [3], "reroll.indices.0"],
  ])("rejects %s reroll indices at %s", (_label, indices, path) => {
    const roll = d6Roll([5, 4, 3], { which: "failed", indices });
    const result = RollSchema.safeParse(roll);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([path]);
  });

  it("rejects reroll indices that point at a die other than a D6", () => {
    const text =
      '{"dice":[{"kind":"d6","face":1},{"kind":"d3","face":1}],"target":3,"reroll":{"which":"failed","indices":[1]}}';
    expect(decodeJson(RollSchema, text)).toMatchObject({
      ok: false,
      error: { path: "reroll.indices.0" },
    });
  });
});

describe("dice.state", () => {
  it("[dice.state#new] gives a new game an empty roll log", () => {
    expect(createNewGame().rolls).toEqual([]);
  });

  it("[dice.state#legacy] decodes a state saved before dice and encodes it with rolls", () => {
    const legacy = DEFAULT_GAME_JSON.replace(',"rolls":[]', "");
    expect(legacy).not.toContain("rolls");

    const decoded = decodeJson(GameStateSchema, legacy);

    expect(decoded).toEqual({ ok: true, value: newGame() });
    expect(decoded.ok && encodeJson(GameStateSchema, decoded.value)).toBe(DEFAULT_GAME_JSON);
  });

  it("keeps the rolls in the game state in order", () => {
    const second = EXAMPLE_ROLL.replace('"target":4', '"target":null');
    const text = gameWithRolls(EXAMPLE_ROLL, second);
    const decoded = decodeJson(GameStateSchema, text);
    expect(decoded.ok && decoded.value.rolls.map(({ target }) => target)).toEqual([4, null]);
    expect(decoded.ok && encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });
});
