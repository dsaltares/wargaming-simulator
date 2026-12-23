import type { Face } from "@wargaming/core/model/dice.ts";
import {
  coastAllowed,
  HIGHEST_SCORE,
  LOWEST_SCORE,
  piecesFor,
  TOPOGRAPHIES,
  type Topography,
} from "#/logic/triumph/terrain-rules.ts";

export type Side = "a" | "b";
export const SIDES: readonly Side[] = ["a", "b"];
export const SIDE_NAMES: Record<Side, string> = { a: "Player A", b: "Player B" };
export const SIDE_EDGES: Record<Side, string> = {
  a: "Player A (far edge)",
  b: "Player B (near edge)",
};

export const RATINGS = [0, 1, 2, 3, 4] as const;

export type Army = { invasion: number; maneuver: number; topographies: readonly Topography[] };
export type Armies = Record<Side, Army>;

/** Two D6: the first Player A's, the second Player B's. */
export type Dice = readonly [Face, Face];

/** One roll of the two players' dice, each die plus a rating. */
export type Contest = { dice: Dice; scores: Record<Side, number> };

export const WIZARD_STEPS = ["topography", "advantage", "score", "pieces", "card"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
export const STEP_NAMES: Record<WizardStep, string> = {
  topography: "Topography",
  advantage: "Tactical advantage",
  score: "Terrain score",
  pieces: "Pieces",
  card: "Card",
};

export type WizardState = {
  step: WizardStep;
  armies: Armies;
  topography: { rolls: readonly Contest[]; battlefield: Topography | null };
  advantage: { rolls: readonly Contest[] };
  score: { roll: Dice | null; chosen: number | null };
};

export type WizardAction =
  | { type: "army"; side: Side; army: Army }
  | { type: "roll"; dice: Dice }
  | { type: "battlefield"; topography: Topography }
  | { type: "score"; score: number }
  | { type: "next" };

const NO_ARMY: Army = { invasion: 0, maneuver: 0, topographies: [] };

// req: tgen.open, tgen.armies
/** The wizard at "Topography"; `triumph-setup` may give the armies. */
export function startWizard(armies: Armies = { a: NO_ARMY, b: NO_ARMY }): WizardState {
  return {
    step: "topography",
    armies,
    topography: { rolls: [], battlefield: null },
    advantage: { rolls: [] },
    score: { roll: null, chosen: null },
  };
}

/** The topographies in their listed order. */
export function sortedTopographies(chosen: readonly Topography[]): Topography[] {
  return TOPOGRAPHIES.filter((topography) => chosen.includes(topography));
}

// req: tgen.topography, tgen.advantage
export function contest(dice: Dice, ratings: Record<Side, number>): Contest {
  return { dice, scores: { a: dice[0] + ratings.a, b: dice[1] + ratings.b } };
}

// req: tgen.topography, tgen.advantage
/** The side with the higher score, or null for a tie. */
export function higher(roll: Contest): Side | null {
  if (roll.scores.a === roll.scores.b) {
    return null;
  }
  return roll.scores.a > roll.scores.b ? "a" : "b";
}

function other(side: Side): Side {
  return side === "a" ? "b" : "a";
}

/** The step's last roll when it wasn't a tie. */
function decided(rolls: readonly Contest[]): Contest | null {
  const last = rolls.at(-1);
  return last !== undefined && higher(last) !== null ? last : null;
}

// req: tgen.topography
/** The player whose homeland is the battlefield: the lower score. */
export function invaded(state: WizardState): Side | null {
  const roll = decided(state.topography.rolls);
  const winner = roll === null ? null : higher(roll);
  return winner === null ? null : other(winner);
}

// req: tgen.topography
export function battlefieldOptions(state: WizardState): Topography[] {
  const side = invaded(state);
  return side === null ? [] : sortedTopographies(state.armies[side].topographies);
}

export type Advantage = { side: Side; score: number };

// req: tgen.advantage
/** The player with the advantage, and the difference, or 0 if the step had a tie. */
export function advantage(state: WizardState): Advantage | null {
  const roll = decided(state.advantage.rolls);
  const side = roll === null ? null : higher(roll);
  if (roll === null || side === null) {
    return null;
  }
  const tied = state.advantage.rolls.some((each) => higher(each) === null);
  return { side, score: tied ? 0 : Math.abs(roll.scores.a - roll.scores.b) };
}

// req: tgen.advantage
/** The players whose die in the step's first roll was 1 or less than their maneuver rating. */
export function flankMarches(state: WizardState): Side[] {
  const first = state.advantage.rolls[0];
  if (first === undefined || advantage(state) === null) {
    return [];
  }
  return SIDES.filter((side, index) => {
    const die = first.dice[index] as Face;
    return die === 1 || die < state.armies[side].maneuver;
  });
}

function rolledScore(state: WizardState): number | null {
  const roll = state.score.roll;
  return roll === null ? null : roll[0] + roll[1];
}

// req: tgen.score
/** The scores on offer: within the advantage score of the roll, from 2 to 12. */
export function scoreOptions(state: WizardState): number[] {
  const rolled = rolledScore(state);
  if (rolled === null) {
    return [];
  }
  const reach = advantage(state)?.score ?? 0;
  const lowest = Math.max(LOWEST_SCORE, rolled - reach);
  const highest = Math.min(HIGHEST_SCORE, rolled + reach);
  return Array.from({ length: highest - lowest + 1 }, (_, i) => lowest + i);
}

// req: tgen.score
export function terrainScore(state: WizardState): number | null {
  return state.score.chosen ?? rolledScore(state);
}

// req: tgen.score, tgen.table
export function scoreSummary(topography: Topography, score: number): string {
  const count = piecesFor(topography, score);
  const pieces = count === 1 ? "1 terrain piece" : `${count} terrain pieces`;
  return `${pieces}, ${coastAllowed(score) ? "coast allowed" : "no coast"}`;
}

// req: tgen.armies
export function armiesFixed(state: WizardState): boolean {
  return state.topography.rolls.length > 0;
}

function rollAgain(rolls: readonly Contest[]): boolean {
  return rolls.length === 0 || decided(rolls) === null;
}

// req: tgen.armies, tgen.topography, tgen.advantage, tgen.score
export function canRoll(state: WizardState): boolean {
  switch (state.step) {
    case "topography":
      return (
        SIDES.every((side) => state.armies[side].topographies.length > 0) &&
        rollAgain(state.topography.rolls)
      );
    case "advantage":
      return rollAgain(state.advantage.rolls);
    case "score":
      return state.score.roll === null;
    default:
      return false;
  }
}

// req: tgen.open
/** Whether the current step is complete, so "Next" is enabled. */
export function canGoNext(state: WizardState): boolean {
  switch (state.step) {
    case "topography":
      return state.topography.battlefield !== null;
    case "advantage":
      return advantage(state) !== null;
    case "score":
      return state.score.roll !== null;
    default:
      return false;
  }
}

function ratingsOf(state: WizardState, rating: "invasion" | "maneuver"): Record<Side, number> {
  return { a: state.armies.a[rating], b: state.armies.b[rating] };
}

function rollTopography(state: WizardState, dice: Dice): WizardState {
  const rolls = [...state.topography.rolls, contest(dice, ratingsOf(state, "invasion"))];
  const rolled = { ...state, topography: { rolls, battlefield: null } };
  const options = battlefieldOptions(rolled);
  const only = options.length === 1 ? (options[0] as Topography) : null;
  return { ...rolled, topography: { rolls, battlefield: only } };
}

function applyRoll(state: WizardState, dice: Dice): WizardState {
  if (!canRoll(state)) {
    return state;
  }
  switch (state.step) {
    case "topography":
      return rollTopography(state, dice);
    case "advantage": {
      const rolls = [...state.advantage.rolls, contest(dice, ratingsOf(state, "maneuver"))];
      return { ...state, advantage: { rolls } };
    }
    default:
      return { ...state, score: { roll: dice, chosen: null } };
  }
}

function next(state: WizardState): WizardState {
  const index = WIZARD_STEPS.indexOf(state.step);
  const step = WIZARD_STEPS[index + 1];
  return canGoNext(state) && step !== undefined ? { ...state, step } : state;
}

// req: tgen.open, tgen.armies, tgen.topography, tgen.advantage, tgen.score
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "army":
      return armiesFixed(state)
        ? state
        : { ...state, armies: { ...state.armies, [action.side]: action.army } };
    case "roll":
      return applyRoll(state, action.dice);
    case "battlefield":
      return battlefieldOptions(state).includes(action.topography)
        ? { ...state, topography: { ...state.topography, battlefield: action.topography } }
        : state;
    case "score":
      return scoreOptions(state).includes(action.score)
        ? { ...state, score: { ...state.score, chosen: action.score } }
        : state;
    case "next":
      return next(state);
  }
}

// req: tgen.topography, tgen.advantage
/** Each player's die and score in a roll. */
export function contestLines(roll: Contest): string[] {
  return SIDES.map(
    (side, index) =>
      `${SIDE_NAMES[side]} rolled ${roll.dice[index]}, for a score of ${roll.scores[side]}.`,
  );
}

export const TIE_TEXT = "A tie. Roll again.";

// req: tgen.advantage
/** Who has the advantage and its score, then who may make a flank march. */
export function advantageLines(state: WizardState): string[] {
  const won = advantage(state);
  if (won === null) {
    return [];
  }
  return [
    `${SIDE_NAMES[won.side]} has the tactical advantage, with a score of ${won.score}.`,
    ...flankMarches(state).map((side) => `${SIDE_NAMES[side]} may make a flank march.`),
  ];
}
