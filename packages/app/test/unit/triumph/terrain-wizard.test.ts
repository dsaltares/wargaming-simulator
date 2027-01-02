import type { Dice } from "@wargaming/core/triumph/setup.ts";
import { describe, expect, it } from "vitest";
import { type Army, chosenArmy } from "#/logic/triumph/army-fields.ts";
import type { TriumphTerrainKind } from "#/logic/triumph/terrain.ts";
import { largeOptions } from "#/logic/triumph/terrain-pieces.ts";
import {
  allowedKinds,
  coastBox,
  pickPieces,
  piecesProblem,
  streamBox,
  type Topography,
} from "#/logic/triumph/terrain-rules.ts";
import {
  canGoNext,
  canRoll,
  layoutPieces,
  placeable,
  startingBattle,
  startWizard,
  wizardReducer,
} from "#/logic/triumph/terrain-wizard.ts";
import {
  battlefieldOptions,
  invaded,
  type Layout,
  piecesStep,
  scoreOptions,
  scoreSummary,
  terrainScore,
  type WizardAction,
  type WizardState,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { advantageLines, contestLines } from "#/logic/triumph/terrain-wizard-text.ts";

const NAMES = { a: "Player 1", b: "Player 2" };

function army(topographies: Topography[], invasion = 0, maneuver = 0): Army {
  return { invasion, maneuver, topographies };
}

function play(state: WizardState, ...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, state);
}

/** A wizard at "Topography" with both players' fields typed, without factions. */
function typed(armies: { a: Army; b: Army }): WizardState {
  return play(
    startWizard(NAMES),
    { type: "army", side: "a", army: armies.a },
    { type: "army", side: "b", army: armies.b },
  );
}

const roll = (a: number, b: number): WizardAction => ({ type: "roll", dice: [a, b] as Dice });
const next: WizardAction = { type: "next" };

/** A wizard at "Tactical advantage", the far player invaded and the battlefield Arable. */
function atAdvantage(maneuverA: number, maneuverB: number): WizardState {
  const state = typed({
    a: army(["arable"], 0, maneuverA),
    b: army(["dry"], 0, maneuverB),
  });
  return play(state, roll(1, 6), next);
}

/** A wizard at "Pieces" on `topography`, the terrain score rolled as `a` and `b`. */
function atPieces(topography: Topography, a: number, b: number): WizardState {
  const state = typed({ a: army([topography]), b: army(["dry"]) });
  return play(state, roll(1, 6), next, roll(2, 1), next, roll(a, b), next);
}

function stepOf(state: WizardState) {
  return piecesStep(state) ?? fail();
}

const kind = (index: number, value: TriumphTerrainKind): WizardAction => ({
  type: "kind",
  index,
  kind: value,
});

describe("the terrain wizard", () => {
  it("[tgen.open#cancel] starts at Topography with ratings of 0 and no topography", () => {
    const state = startWizard(NAMES);
    expect(state.step).toBe("topography");
    expect(state.armies).toEqual({
      a: { type: "typed", army: { invasion: 0, maneuver: 0, topographies: [] } },
      b: { type: "typed", army: { invasion: 0, maneuver: 0, topographies: [] } },
    });
    expect(canGoNext(state)).toBe(false);
  });

  it("[tgen.armies#ready] Roll is disabled until both players have a topography", () => {
    let state = startWizard(NAMES);
    expect(canRoll(state)).toBe(false);
    state = play(state, { type: "army", side: "a", army: army(["arable", "hilly"]) });
    expect(canRoll(state)).toBe(false);
    state = play(state, { type: "army", side: "b", army: army(["dry"]) });
    expect(canRoll(state)).toBe(true);
    expect(canGoNext(state)).toBe(false);
  });

  it("[tgen.armies#ready] the armies can't be changed after the first roll", () => {
    const state = play(typed({ a: army(["arable"]), b: army(["dry"]) }), roll(3, 3), {
      type: "army",
      side: "a",
      army: army(["forest"], 4),
    });
    expect(chosenArmy(state.armies.a)).toEqual(army(["arable"]));
  });

  it("[tgen.topography#lower] a tie at 5, then 6 and 5, and the battlefield asked for from Arable and Hilly", () => {
    let state = typed({ a: army(["steppe"], 3), b: army(["hilly", "arable"], 1) });

    state = play(state, roll(2, 4));
    expect(contestLines(state.topography.rolls[0] ?? fail(), NAMES)).toEqual([
      "Player 1 rolled 2, for a score of 5.",
      "Player 2 rolled 4, for a score of 5.",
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
    const state = play(typed({ a: army(["steppe"]), b: army(["dry"]) }), roll(5, 2));
    expect(state.topography.battlefield).toBe("dry");
    expect(canGoNext(state)).toBe(true);
  });

  it("[tgen.topography#lower] a battlefield the invaded player doesn't have is refused", () => {
    const state = play(typed({ a: army(["steppe"]), b: army(["dry", "marsh"]) }), roll(5, 2), {
      type: "battlefield",
      topography: "steppe",
    });
    expect(state.topography.battlefield).toBeNull();
  });

  it("[tgen.advantage#clear] with 3 and 1 and the dice 2 and 1, Player 1 has 3 and both may flank march", () => {
    const state = play(atAdvantage(3, 1), roll(2, 1));
    expect(advantageLines(state)).toEqual([
      "Player 1 has the tactical advantage, with a score of 3.",
      "Player 1 may make a flank march.",
      "Player 2 may make a flank march.",
    ]);
    expect(canRoll(state)).toBe(false);
    expect(canGoNext(state)).toBe(true);
  });

  it("[tgen.advantage#tie] with 3 and 1, the dice 3 and 5, then 1 and 6, Player 2 has 0 and no one flank marches", () => {
    let state = play(atAdvantage(3, 1), roll(3, 5));
    expect(advantageLines(state)).toEqual([]);
    expect(canRoll(state)).toBe(true);
    expect(canGoNext(state)).toBe(false);

    state = play(state, roll(1, 6));
    expect(advantageLines(state)).toEqual([
      "Player 2 has the tactical advantage, with a score of 0.",
    ]);
  });

  it("[tgen.deploy#start] with maneuver ratings of 1 and 2 and the dice 1 and 4, the near player has the advantage and the far one a flank march", () => {
    expect(startingBattle(atAdvantage(1, 2))).toBeNull();

    expect(startingBattle(play(atAdvantage(1, 2), roll(1, 4)))).toEqual({
      advantage: "b",
      flankMarches: ["a"],
      lateCamps: [],
      step: "first-camp",
    });
  });

  it("[tgen.advantage#tie] only the step's first roll counts for flank marches", () => {
    const state = play(atAdvantage(3, 1), roll(3, 5), roll(1, 1));
    expect(advantageLines(state)).toEqual([
      "Player 1 has the tactical advantage, with a score of 0.",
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

describe('the terrain wizard\'s step "Pieces"', () => {
  it("[tgen.water#either] on Marsh at 7, a stream leaves 4 numbered pieces and disables Coast; a coast leaves 5 and disables Stream", () => {
    let state = atPieces("marsh", 3, 4);
    expect(stepOf(state).choices.pieces).toHaveLength(5);

    state = play(state, { type: "stream", checked: true });
    let step = stepOf(state);
    expect(step.choices.pieces).toHaveLength(4);
    expect(coastBox("marsh", 7, step.choices)).toEqual({ checked: false, enabled: false });
    expect(play(state, { type: "coast", checked: true })).toEqual(state);

    state = play(state, { type: "stream", checked: false }, { type: "coast", checked: true });
    step = stepOf(state);
    expect(step.choices.pieces).toHaveLength(5);
    expect(step.choices.water).toBe("coast");
    expect(streamBox("marsh", 7, step.choices)).toEqual({ checked: false, enabled: false });
  });

  it("[tgen.water#either] a stream keeps pieces 1 to n and the Large pieces, and unchecking it adds a piece without a type", () => {
    let state = play(atPieces("marsh", 3, 4), kind(1, "wood"), { type: "large", large: 2 });
    state = play(state, { type: "stream", checked: true }, { type: "stream", checked: false });
    const { choices } = stepOf(state);
    expect(choices.pieces.map((piece) => piece.kind)).toEqual(["marsh", "wood", null, null, null]);
    expect(choices.large).toBe(2);
  });

  it("[tgen.water#delta] on Delta at 5 the coast is checked and fixed, the stream disabled, and there are 3 numbered pieces", () => {
    let state = atPieces("delta", 2, 3);
    const step = stepOf(state);
    expect(coastBox("delta", 5, step.choices)).toEqual({ checked: true, enabled: false });
    expect(streamBox("delta", 5, step.choices).enabled).toBe(false);
    expect(step.choices.pieces.map((piece) => piece.kind)).toEqual(["marsh", null, null]);

    state = play(state, { type: "coast", checked: false }, { type: "stream", checked: true });
    expect(stepOf(state).choices.water).toBe("coast");
  });

  it("[tgen.pieces#limits] on Arable with 5 pieces, piece 1 is the only Village, one Gentle hill, Large 0 to 2, and no Shape", () => {
    let state = atPieces("arable", 5, 5);
    let step = stepOf(state);
    expect(step.choices.pieces.map((piece) => piece.kind)).toEqual([
      "village",
      null,
      null,
      null,
      null,
    ]);
    expect(allowedKinds("arable", step.choices, 1)).not.toContain("village");

    state = play(state, kind(1, "hill"), kind(2, "hill"), kind(3, "village"));
    step = stepOf(state);
    expect(step.choices.pieces[1]?.kind).toBe("hill");
    expect(step.choices.pieces[2]?.kind).toBeNull();
    expect(step.choices.pieces[3]?.kind).toBeNull();
    expect(largeOptions(step)).toEqual([0, 1, 2]);

    expect(step.choices.pieces.every((piece) => !("shape" in piece))).toBe(true);
    expect(play(state, { type: "large", large: 3 })).toEqual(state);
  });

  it("[tgen.pieces#complete] on Forest with 3 pieces, Marsh, Marsh and Wooded hill lack Woods, and Woods completes it", () => {
    let state = play(atPieces("forest", 1, 2), kind(0, "marsh"), kind(1, "marsh"));
    expect(canGoNext(state)).toBe(false);

    state = play(state, kind(2, "wooded-hill"));
    expect(piecesProblem("forest", stepOf(state).choices)).toBe(
      "At least one piece must be Woods.",
    );
    expect(canGoNext(state)).toBe(false);

    state = play(state, kind(2, "wood"));
    expect(canGoNext(state)).toBe(true);
    expect(play(state, next).step).toBe("card");
  });

  it("[tgen.pick#legal] a pick fills the step in and enables Next, and can be changed by hand after", () => {
    let state = atPieces("hilly", 6, 6);
    let draws = 0;
    const random = () => (draws++ * 2654435761) % 2 ** 32;
    for (let i = 0; i < 5; i++) {
      state = play(state, { type: "pick", choices: pickPieces("hilly", 12, random) });
      expect(canGoNext(state)).toBe(true);
    }
    state = play(state, { type: "large", large: 0 });
    expect(stepOf(state).choices.large).toBe(0);
  });
});

describe('the terrain wizard\'s step "Card"', () => {
  const card1 = { number: 1, turned: false };
  const laid: Layout = [
    {
      kind: "wood",
      position: { x: 0, y: 0 },
      facing: 0,
      size: { type: "area", outline: "oval", width: 100, depth: 100 },
    },
  ];

  function atCard(): WizardState {
    const state = play(
      atPieces("forest", 1, 2),
      kind(0, "marsh"),
      kind(1, "marsh"),
      kind(2, "wood"),
    );
    return play(state, next);
  }

  it("[tgen.card#turn] a drawn card and its layout are kept, and turning or laying out again replaces the layout", () => {
    let state = atCard();
    expect(state.card).toBeNull();
    expect(placeable(state)).toBeNull();

    state = play(state, { type: "card", card: { current: card1, layout: laid } });
    expect(state.card).toEqual({ current: card1, layout: laid });
    expect(placeable(state)).toBe(laid);

    state = play(state, {
      type: "card",
      card: { current: { number: 1, turned: true }, layout: [] },
    });
    expect(state.card?.current).toEqual({ number: 1, turned: true });
    state = play(state, { type: "layout", layout: laid });
    expect(state.card).toEqual({ current: { number: 1, turned: true }, layout: laid });
  });

  it("[tgen.place#one-step] a failed layout can't be placed", () => {
    const state = play(atCard(), { type: "card", card: { current: card1, layout: null } });
    expect(placeable(state)).toBeNull();
  });

  it("[tgen.open#cancel] Back returns to Pieces with the card kept, and Next leads back to it", () => {
    let state = play(atCard(), { type: "card", card: { current: card1, layout: laid } });

    state = play(state, { type: "back" });
    expect(state.step).toBe("pieces");
    expect(placeable(state)).toBeNull();
    state = play(state, kind(1, "wood"), next);
    expect(state.step).toBe("card");
    expect(state.card?.current).toEqual(card1);
  });

  it("[tgen.card#turn] a card is only drawn at Card, and Back is ignored elsewhere", () => {
    const pieces = atPieces("forest", 1, 2);
    expect(play(pieces, { type: "card", card: { current: card1, layout: laid } }).card).toBeNull();
    expect(play(pieces, { type: "back" }).step).toBe("pieces");
  });

  it("[tgen.place#one-step] the pieces to lay out are the chosen ones, the first Large, then the water", () => {
    const choices = {
      pieces: [{ kind: "village" as const }, { kind: "marsh" as const }],
      large: 1,
      water: "coast" as const,
    };
    expect(layoutPieces(choices)).toEqual({
      areas: [
        { kind: "village", size: "large" },
        { kind: "marsh", size: "small" },
      ],
      water: "coast",
    });
  });
});

function fail(): never {
  throw new Error("Missing");
}
