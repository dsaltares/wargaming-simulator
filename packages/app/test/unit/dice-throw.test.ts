import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { Die, Roll } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { moveCommand, STAND_A, threeStands } from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { type LatestRoll, latestRoll, stillLandsOn, throwOf } from "#/logic/dice-throw.ts";

function d6s(faces: number[]): Die[] {
  return faces.map((face) => ({ kind: "d6", face }));
}

const ROLL: Command = { type: "dice.roll", args: { dice: d6s([1, 4, 2, 6]), target: 4, seed: 7 } };
const REROLL: Command = {
  type: "dice.reroll",
  args: { which: "failed", faces: [3, 5], seed: 12 },
};

function applied(state: GameState, ...commands: Command[]): GameState {
  return commands.reduce((current, command) => {
    const result = applyCommand(current, command);
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    return result.state;
  }, state);
}

function latest(roll: Roll | undefined, count = 1): LatestRoll {
  return { count, roll };
}

describe("the roll a tumble lands on", () => {
  it("is the same after a change that isn't a roll, even when the roll is applied again", () => {
    const rolled = applied(threeStands(), ROLL);
    const again = applied(threeStands(), moveCommand(STAND_A, 100), ROLL);

    expect(
      stillLandsOn(latestRoll(rolled), latestRoll(applied(rolled, moveCommand(STAND_A, 100)))),
    ).toBe(true);
    expect(stillLandsOn(latestRoll(rolled), latestRoll(again))).toBe(true);
  });

  it("changes with another roll, a reroll, an undone roll or a new game", () => {
    const rolled = applied(createNewGame(), ROLL);

    const other: Command = { type: "dice.roll", args: { dice: d6s([6]), target: null, seed: 3 } };

    expect(stillLandsOn(latestRoll(rolled), latestRoll(applied(rolled, other)))).toBe(false);
    expect(stillLandsOn(latestRoll(rolled), latestRoll(applied(rolled, REROLL)))).toBe(false);
    expect(stillLandsOn(latestRoll(rolled), latestRoll(createNewGame()))).toBe(false);
    expect(stillLandsOn(latestRoll(createNewGame()), latestRoll(createNewGame()))).toBe(true);
  });

  it("compares the dice, the target and the reroll", () => {
    const scatter: Die = { kind: "scatter", face: 2, heading: 900 };
    const roll: Roll = { dice: [scatter, ...d6s([3])], target: 4, reroll: null };
    const reroll: Roll = { ...roll, reroll: { which: "failed", indices: [1] } };

    expect(stillLandsOn(latest(roll), latest({ ...roll, dice: [...roll.dice] }))).toBe(true);
    expect(
      stillLandsOn(
        latest(roll),
        latest({ ...roll, dice: [{ ...scatter, heading: 0 }, ...d6s([3])] }),
      ),
    ).toBe(false);
    expect(stillLandsOn(latest(roll), latest({ ...roll, dice: d6s([2, 3]) }))).toBe(false);
    expect(stillLandsOn(latest(roll), latest({ ...roll, dice: d6s([3]) }))).toBe(false);
    expect(stillLandsOn(latest(roll), latest({ ...roll, target: 5 }))).toBe(false);
    expect(stillLandsOn(latest(roll), latest(reroll))).toBe(false);
    expect(
      stillLandsOn(
        latest(reroll),
        latest({ ...reroll, reroll: { which: "failed", indices: [1] } }),
      ),
    ).toBe(true);
    expect(
      stillLandsOn(
        latest(reroll),
        latest({ ...reroll, reroll: { which: "successes", indices: [1] } }),
      ),
    ).toBe(false);
    expect(
      stillLandsOn(
        latest(reroll),
        latest({ ...reroll, reroll: { which: "failed", indices: [0] } }),
      ),
    ).toBe(false);
    expect(stillLandsOn(latest(roll, 2), latest(roll))).toBe(false);
    expect(stillLandsOn(latest(roll), latest(roll, 2))).toBe(true);
  });
});

describe("the dice a command throws", () => {
  it("are every die of a roll, with its seed", () => {
    expect(throwOf(ROLL, applied(createNewGame(), ROLL))).toEqual({
      seed: 7,
      indices: [0, 1, 2, 3],
    });
  });

  it("are the rerolled dice of a reroll, with its seed", () => {
    expect(throwOf(REROLL, applied(createNewGame(), ROLL, REROLL))).toEqual({
      seed: 12,
      indices: [0, 2],
    });
  });

  it("are none for a command that isn't a roll", () => {
    const moved = moveCommand(STAND_A, 100);

    expect(throwOf(moved, applied(threeStands(), ROLL, moved))).toBeNull();
    expect(throwOf(moved, applied(threeStands(), moved))).toBeNull();
  });

  it("are none for a roll or a reroll that another roll shown on top hides", () => {
    const other: Command = { type: "dice.roll", args: { dice: d6s([6]), target: null, seed: 3 } };
    const otherReroll: Command = {
      type: "dice.reroll",
      args: { which: "successes", faces: [1, 1], seed: 4 },
    };

    expect(throwOf(ROLL, applied(createNewGame(), ROLL, other))).toBeNull();
    expect(throwOf(REROLL, applied(createNewGame(), ROLL, REROLL, other))).toBeNull();
    expect(throwOf(REROLL, applied(createNewGame(), ROLL, otherReroll))).toBeNull();
    expect(throwOf(REROLL, applied(createNewGame(), ROLL, REROLL, ROLL))).toBeNull();
  });
});
