import { itemAt } from "@wargaming/core/lists.ts";
import type { Face } from "@wargaming/core/model/dice.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import { otherSide, SIDES, type Side } from "@wargaming/core/triumph/battle.ts";
import {
  type Army,
  type ArmyFieldName,
  type ArmyInput,
  chosenArmy,
  inputFaction,
} from "#/logic/triumph/army-fields.ts";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import type { BuilderList } from "#/logic/triumph/builder-list.ts";
import type { TriumphTerrainKind } from "#/logic/triumph/terrain.ts";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";
import {
  coastAllowed,
  HIGHEST_SCORE,
  LOWEST_SCORE,
  type PiecesChoices,
  piecesFor,
  TOPOGRAPHIES,
  type Topography,
} from "#/logic/triumph/terrain-rules.ts";

/** The step "Pieces": the battlefield, the score and the choices so far. */
export type PiecesStep = { topography: Topography; score: number; choices: PiecesChoices };

export const RATINGS = [0, 1, 2, 3, 4] as const;

export type Armies = Record<Side, Army>;

export type SideFactions = Partial<Record<Side, Faction>>;

/** The lists imported in the wizard, applied on the first "Roll". */
export type SideImports = Partial<Record<Side, BuilderList>>;

/** Two D6: the first the far player's, the second the near player's. */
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

/** The pieces laid out on the card, or null when the layout failed. */
export type Layout = readonly LaidOutPiece[] | null;

/** The card drawn in the wizard, as turned, and its layout. */
export type CardStep = { current: CurrentCard; layout: Layout };

export type WizardState = {
  step: WizardStep;
  names: SideNames;
  armies: Record<Side, ArmyInput>;
  imports: SideImports;
  topography: { rolls: readonly Contest[]; battlefield: Topography | null };
  advantage: { rolls: readonly Contest[] };
  score: { roll: Dice | null; chosen: number | null };
  pieces: PiecesChoices | null;
  card: CardStep | null;
};

export type WizardAction =
  | { type: "faction"; side: Side; faction: Faction | undefined }
  | { type: "import"; side: Side; list: BuilderList }
  | { type: "entry"; side: Side; field: ArmyFieldName; index: number }
  | { type: "army"; side: Side; army: Army }
  | { type: "roll"; dice: Dice }
  | { type: "battlefield"; topography: Topography }
  | { type: "score"; score: number }
  | { type: "stream"; checked: boolean }
  | { type: "coast"; checked: boolean }
  | { type: "kind"; index: number; kind: TriumphTerrainKind }
  | { type: "large"; large: number }
  | { type: "pick"; choices: PiecesChoices }
  | { type: "next" }
  | { type: "back" }
  | { type: "card"; card: CardStep }
  | { type: "layout"; layout: Layout };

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

/** The step's last roll when it wasn't a tie. */
export function decided(rolls: readonly Contest[]): Contest | null {
  const last = rolls.at(-1);
  return last !== undefined && higher(last) !== null ? last : null;
}

// req: tgen.topography
/** The player whose homeland is the battlefield: the lower score. */
export function invaded(state: WizardState): Side | null {
  const roll = decided(state.topography.rolls);
  const winner = roll === null ? null : higher(roll);
  return winner === null ? null : otherSide(winner);
}

// req: tgen.faction, tgen.armies
/** Both players' armies, or null while a field is still to be answered. */
export function chosenArmies(state: WizardState): Armies | null {
  const a = chosenArmy(state.armies.a);
  const b = chosenArmy(state.armies.b);
  return a === null || b === null ? null : { a, b };
}

// req: tgen.save-factions
export function wizardFactions(state: WizardState): SideFactions {
  const a = inputFaction(state.armies.a);
  const b = inputFaction(state.armies.b);
  return { ...(a === undefined ? {} : { a }), ...(b === undefined ? {} : { b }) };
}

// req: tgen.topography, tgen.faction
export function battlefieldOptions(state: WizardState): Topography[] {
  const side = invaded(state);
  const armies = chosenArmies(state);
  return side === null || armies === null ? [] : sortedTopographies(armies[side].topographies);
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
  const armies = chosenArmies(state);
  if (first === undefined || armies === null || advantage(state) === null) {
    return [];
  }
  return SIDES.filter((side, index) => {
    const die = itemAt(first.dice, index);
    return die === 1 || die < armies[side].maneuver;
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

// req: tgen.pieces
export function piecesStep(state: WizardState): PiecesStep | null {
  const topography = state.topography.battlefield;
  const score = terrainScore(state);
  if (topography === null || score === null || state.pieces === null) {
    return null;
  }
  return { topography, score, choices: state.pieces };
}
