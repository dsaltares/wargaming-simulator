import { describe, expect, it } from "vitest";
import type { Topography } from "#/logic/triumph/terrain-rules.ts";
import {
  type Army,
  advantageLines,
  battlefieldOptions,
  canGoNext,
  canRoll,
  contestLines,
  type Dice,
  invaded,
  scoreOptions,
  scoreSummary,
  startWizard,
  terrainScore,
  type WizardAction,
  type WizardState,
  wizardReducer,
} from "#/logic/triumph/terrain-wizard.ts";

function army(topographies: Topography[], invasion = 0, maneuver = 0): Army {
  return { invasion, maneuver, topographies };
}

function play(state: WizardState, ...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, state);
}

const roll = (a: number, b: number): WizardAction => ({ type: "roll", dice: [a, b] as Dice });
const next: WizardAction = { type: "next" };

/** A wizard at "Tactical advantage", A invaded and the battlefield Arable. */
function atAdvantage(maneuverA: number, maneuverB: number): WizardState {
  const state = startWizard({
    a: army(["arable"], 0, maneuverA),
    b: army(["dry"], 0, maneuverB),
  });
  return play(state, roll(1, 6), next);
}

describe("the terrain wizard", () => {
  it("[tgen.open#cancel] starts at Topography with ratings of 0 and no topography", () => {
    const state = startWizard();
    expect(state.step).toBe("topography");
    expect(state.armies).toEqual({
      a: { invasion: 0, maneuver: 0, topographies: [] },
      b: { invasion: 0, maneuver: 0, topographies: [] },
    });
    expect(canGoNext(state)).toBe(false);
  });

  it("[tgen.armies#ready] Roll is disabled until both players have a topography", () => {
    let state = startWizard();
    expect(canRoll(state)).toBe(false);
    state = play(state, { type: "army", side: "a", army: army(["arable", "hilly"]) });
    expect(canRoll(state)).toBe(false);
    state = play(state, { type: "army", side: "b", army: army(["dry"]) });
    expect(canRoll(state)).toBe(true);
  });

  it("[tgen.armies#ready] the armies can't be changed after the first roll", () => {
    const state = play(startWizard({ a: army(["arable"]), b: army(["dry"]) }), roll(3, 3), {
      type: "army",
      side: "a",
      army: army(["forest"], 4),
    });
    expect(state.armies.a).toEqual(army(["arable"]));
  });

  it("[tgen.topography#lower] a tie at 5, then 6 and 5, and the battlefield asked for from Arable and Hilly", () => {
    let state = startWizard({ a: army(["steppe"], 3), b: army(["hilly", "arable"], 1) });

    state = play(state, roll(2, 4));
    expect(contestLines(state.topography.rolls[0] ?? fail())).toEqual([
      "Player A rolled 2, for a score of 5.",
      "Player B rolled 4, for a score of 5.",
    ]);
    expect(invaded(state)).toBeNull();
    expect(canRoll(state)).toBe(true);
    expect(canGoNext(state)).toBe(false);

    state = play(state, roll(3, 4));
    expect(state.topography.rolls.at(-1)?.scores).toEqual({ a: 6, b: 5 });
    expect(invaded(state)).toBe("b");
    expect(battlefieldOptions(state)).toEqual(["arable", "hilly"]);
    expect(canRoll(state)).toBe(false);
    expect(canGoNext(state)).toBe(false);

    state = play(state, { type: "battlefield", topography: "hilly" });
    expect(canGoNext(state)).toBe(true);
    expect(play(state, next).step).toBe("advantage");
  });

  it("[tgen.topography#lower] a single home topography is the battlefield at once", () => {
    const state = play(startWizard({ a: army(["steppe"]), b: army(["dry"]) }), roll(5, 2));
    expect(state.topography.battlefield).toBe("dry");
    expect(canGoNext(state)).toBe(true);
  });

  it("[tgen.topography#lower] a battlefield the invaded player doesn't have is refused", () => {
    const state = play(
      startWizard({ a: army(["steppe"]), b: army(["dry", "marsh"]) }),
      roll(5, 2),
      {
        type: "battlefield",
        topography: "steppe",
      },
    );
    expect(state.topography.battlefield).toBeNull();
  });

  it("[tgen.advantage#clear] with 3 and 1 and the dice 2 and 1, Player A has 3 and both may flank march", () => {
    const state = play(atAdvantage(3, 1), roll(2, 1));
    expect(advantageLines(state)).toEqual([
      "Player A has the tactical advantage, with a score of 3.",
      "Player A may make a flank march.",
      "Player B may make a flank march.",
    ]);
    expect(canRoll(state)).toBe(false);
    expect(canGoNext(state)).toBe(true);
  });

  it("[tgen.advantage#tie] with 3 and 1, the dice 3 and 5, then 1 and 6, Player B has 0 and no one flank marches", () => {
    let state = play(atAdvantage(3, 1), roll(3, 5));
    expect(advantageLines(state)).toEqual([]);
    expect(canRoll(state)).toBe(true);
    expect(canGoNext(state)).toBe(false);

    state = play(state, roll(1, 6));
    expect(advantageLines(state)).toEqual([
      "Player B has the tactical advantage, with a score of 0.",
    ]);
  });

  it("[tgen.advantage#tie] only the step's first roll counts for flank marches", () => {
    const state = play(atAdvantage(3, 1), roll(3, 5), roll(1, 1));
    expect(advantageLines(state)).toEqual([
      "Player A has the tactical advantage, with a score of 0.",
    ]);
  });

  it("[tgen.score#change] an advantage of 2 and the dice 1 and 2 offer 2 to 5, starting at 3", () => {
    let state = play(atAdvantage(2, 0), roll(2, 2), next);
    expect(state.step).toBe("score");
    expect(canGoNext(state)).toBe(false);

    state = play(state, roll(1, 2));
    expect(scoreOptions(state)).toEqual([2, 3, 4, 5]);
    expect(terrainScore(state)).toBe(3);
    expect(scoreSummary("arable", 3)).toBe("2 terrain pieces, no coast");
    expect(canRoll(state)).toBe(false);
    expect(canGoNext(state)).toBe(true);

    state = play(state, { type: "score", score: 4 });
    expect(terrainScore(state)).toBe(4);
    expect(scoreSummary("arable", 4)).toBe("2 terrain pieces, coast allowed");

    state = play(state, { type: "score", score: 6 });
    expect(terrainScore(state)).toBe(4);
  });

  it("[tgen.score#change] with an advantage score of 0 only the roll is offered", () => {
    const state = play(atAdvantage(0, 0), roll(5, 5), roll(6, 1), next, roll(6, 6));
    expect(scoreOptions(state)).toEqual([12]);
  });

  it("[tgen.score#change] the list is cut at 12", () => {
    const state = play(atAdvantage(0, 0), roll(3, 1), next, roll(6, 5));
    expect(scoreOptions(state)).toEqual([9, 10, 11, 12]);
  });

  it("[tgen.score#change] Next on Terrain score leads to Pieces, where Next is disabled", () => {
    const state = play(atAdvantage(0, 0), roll(2, 1), next, roll(3, 3), next, next);
    expect(state.step).toBe("pieces");
    expect(canGoNext(state)).toBe(false);
    expect(canRoll(state)).toBe(false);
  });
});

function fail(): never {
  throw new Error("Missing");
}
