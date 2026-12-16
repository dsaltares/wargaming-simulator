import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { type Die, type RerollWhich, type Roll, RollSchema, rerollIndices } from "#/model/dice.ts";
import type { GameState } from "#/model/game-state.ts";
import { newGame, okState, rejectedCode } from "./fixtures.ts";

const ROLL_TEXT =
  '{"type":"dice.roll","args":{"dice":[{"kind":"d6","face":4},{"kind":"scatter","face":2,"heading":1350}],"target":4,"seed":7}}';
const REROLL_TEXT = '{"type":"dice.reroll","args":{"which":"failed","faces":[6,1],"seed":12}}';

function decodeError(text: string) {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : result.error;
}

function d6s(...faces: number[]): Die[] {
  return faces.map((face) => ({ kind: "d6", face }));
}

function rollCommand(dice: Die[], target: number | null = null, seed = 1): Command {
  return { type: "dice.roll", args: { dice, target, seed } };
}

function rerollCommand(which: RerollWhich, faces: number[], seed = 1): Command {
  return { type: "dice.reroll", args: { which, faces, seed } };
}

function gameWithLatest(dice: Die[], target: number | null): GameState {
  return { ...newGame(), rolls: [{ dice, target, reroll: null }] };
}

/** The game of `dice.reroll#failed` before the reroll. */
function failedRerollGame(): GameState {
  return gameWithLatest([...d6s(1, 4, 2, 6), { kind: "artillery", face: 3 }], 4);
}

function latestRoll(state: GameState): Roll | undefined {
  return state.rolls.at(-1);
}

describe("dice.commands", () => {
  it.each([ROLL_TEXT, REROLL_TEXT])("[dice.commands#json] decodes and encodes back %s", (text) => {
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("[dice.commands#seed-range] rejects a seed of 4294967296 at args.seed", () => {
    expect(decodeError(ROLL_TEXT.replace('"seed":7', '"seed":4294967296'))).toEqual({
      code: "invalid-shape",
      path: "args.seed",
      message: expect.stringMatching(/./),
    });
  });

  it("accepts a seed of 4294967295 and rejects -1", () => {
    expect(decodeError(ROLL_TEXT.replace('"seed":7', '"seed":4294967295'))).toBeUndefined();
    expect(decodeError(REROLL_TEXT.replace('"seed":12', '"seed":-1'))?.path).toBe("args.seed");
  });

  it("rejects a reroll face of 7 at args.faces.1", () => {
    expect(decodeError(REROLL_TEXT.replace("[6,1]", "[6,7]"))?.path).toBe("args.faces.1");
  });
});

describe("dice.roll", () => {
  it("[dice.roll#append] appends a first roll without the seed and changes nothing else", () => {
    const s0 = newGame();
    const dice: Die[] = [...d6s(3, 5), { kind: "artillery", face: 6 }];

    const s1 = okState(applyCommand(s0, rollCommand(dice, null, 1)));

    expect(s1.rolls.map((roll) => encodeJson(RollSchema, roll))).toEqual([
      '{"dice":[{"kind":"d6","face":3},{"kind":"d6","face":5},{"kind":"artillery","face":6}],"target":null,"reroll":null}',
    ]);
    expect({ ...s1, rolls: [] }).toEqual(s0);
    expect(s1.table).toBe(s0.table);
    expect(s1.stands).toBe(s0.stands);
    expect(s1.units).toBe(s0.units);
  });

  it("[dice.roll#order] keeps rolls oldest first", () => {
    const s1 = okState(applyCommand(newGame(), rollCommand(d6s(2))));
    const s2 = okState(applyCommand(s1, rollCommand(d6s(6))));

    expect(s2.rolls.map((roll) => roll.dice)).toEqual([d6s(2), d6s(6)]);
  });
});

describe("dice.reroll", () => {
  it("[dice.reroll#failed] rerolls the failed D6s and keeps the roll before", () => {
    const s0 = failedRerollGame();

    const s1 = okState(applyCommand(s0, rerollCommand("failed", [5, 3])));

    expect(s1.rolls).toHaveLength(2);
    expect(s1.rolls[0]).toBe(s0.rolls[0]);
    expect(latestRoll(s1)).toEqual({
      dice: [...d6s(5, 4, 3, 6), { kind: "artillery", face: 3 }],
      target: 4,
      reroll: { which: "failed", indices: [0, 2] },
    });
  });

  it("[dice.reroll#successes] rerolls the successful D6s", () => {
    const s1 = okState(applyCommand(failedRerollGame(), rerollCommand("successes", [1, 2])));

    const d6Faces = latestRoll(s1)
      ?.dice.filter((die) => die.kind === "d6")
      .map((die) => die.face);
    expect(d6Faces).toEqual([1, 1, 2, 2]);
    expect(latestRoll(s1)?.reroll).toEqual({ which: "successes", indices: [1, 3] });
  });

  it("[dice.reroll#no-roll] fails with no-roll on a new game", () => {
    const s0 = newGame();

    expect(rejectedCode(s0, rerollCommand("failed", [5]))).toBe("no-roll");
    expect(s0.rolls).toEqual([]);
  });

  it("[dice.reroll#no-target] fails with no-target when the latest roll has no target", () => {
    const s0 = gameWithLatest(d6s(1, 2), null);

    expect(rejectedCode(s0, rerollCommand("failed", [5, 6]))).toBe("no-target");
  });

  it("[dice.reroll#nothing] fails with nothing-to-reroll when no D6 failed", () => {
    const s0 = gameWithLatest(d6s(4, 5), 4);

    expect(rejectedCode(s0, rerollCommand("failed", []))).toBe("nothing-to-reroll");
  });

  it("[dice.reroll#mismatch] fails with reroll-mismatch on too few faces", () => {
    expect(rejectedCode(failedRerollGame(), rerollCommand("failed", [5]))).toBe("reroll-mismatch");
  });

  it("fails with reroll-mismatch on too many faces", () => {
    expect(rejectedCode(failedRerollGame(), rerollCommand("failed", [5, 3, 2]))).toBe(
      "reroll-mismatch",
    );
  });

  it("[dice.reroll#d3-kept] never rerolls a D3", () => {
    const s0 = gameWithLatest([...d6s(1), { kind: "d3", face: 1 }], 3);

    const s1 = okState(applyCommand(s0, rerollCommand("failed", [6])));

    expect(latestRoll(s1)).toEqual({
      dice: [...d6s(6), { kind: "d3", face: 1 }],
      target: 3,
      reroll: { which: "failed", indices: [0] },
    });
  });

  it("rerolls the latest roll, itself a reroll", () => {
    const s1 = okState(applyCommand(failedRerollGame(), rerollCommand("failed", [1, 6])));
    const s2 = okState(applyCommand(s1, rerollCommand("failed", [4])));

    expect(latestRoll(s2)?.dice.slice(0, 4)).toEqual(d6s(4, 4, 6, 6));
    expect(latestRoll(s2)?.reroll).toEqual({ which: "failed", indices: [0] });
  });
});

describe("rerollIndices", () => {
  const roll: Roll = {
    dice: [
      ...d6s(1, 4),
      { kind: "scatter", face: 1, heading: 0 },
      { kind: "d3", face: 6 },
      ...d6s(6),
    ],
    target: 4,
    reroll: null,
  };

  it("picks the D6s below the target for failed and at least it for successes", () => {
    expect(rerollIndices(roll, "failed")).toEqual([0]);
    expect(rerollIndices(roll, "successes")).toEqual([1, 4]);
  });

  it("picks nothing when the roll has no target", () => {
    expect(rerollIndices({ ...roll, target: null }, "failed")).toEqual([]);
    expect(rerollIndices({ ...roll, target: null }, "successes")).toEqual([]);
  });
});
