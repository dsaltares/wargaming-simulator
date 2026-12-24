import type { Face } from "@wargaming/core/model/dice.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { ArmyImport } from "@wargaming/core/triumph/army-import.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import { type Battle, SIDES, type Side } from "@wargaming/core/triumph/battle.ts";
import {
  type Army,
  type ArmyFieldName,
  type ArmyInput,
  chosenArmy,
  inputFaction,
  startingInput,
  withEntry,
} from "#/logic/triumph/army-fields.ts";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import type { BuilderList } from "#/logic/triumph/builder-list.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import type { TriumphTerrainKind } from "#/logic/triumph/terrain.ts";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";
import type { LaidOutPiece, LayoutPieces } from "#/logic/triumph/terrain-layout.ts";
import {
  allowedKinds,
  coastAllowed,
  coastBox,
  HIGHEST_SCORE,
  LOWEST_SCORE,
  largeMost,
  type PieceChoice,
  type PiecesChoices,
  piecesFor,
  piecesProblem,
  startingChoices,
  streamBox,
  TOPOGRAPHIES,
  type Topography,
  withWater,
} from "#/logic/triumph/terrain-rules.ts";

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

// req: tgen.open, tgen.armies, tgen.faction, battle.edges
/** The wizard at "Topography", for the players and factions read when it opens. */
export function startWizard(names: SideNames, factions: SideFactions = {}): WizardState {
  return {
    step: "topography",
    names,
    armies: { a: startingInput(factions.a), b: startingInput(factions.b) },
    imports: {},
    topography: { rolls: [], battlefield: null },
    advantage: { rolls: [] },
    score: { roll: null, chosen: null },
    pieces: null,
    card: null,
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
    const die = first.dice[index] as Face;
    return die === 1 || die < armies[side].maneuver;
  });
}

// req: tgen.deploy
/** The deployment "Place terrain" starts: at its first camp, with no camp placed late. */
export function startingBattle(state: WizardState): Battle | null {
  const won = advantage(state);
  if (won === null) {
    return null;
  }
  return {
    advantage: won.side,
    flankMarches: flankMarches(state),
    lateCamps: [],
    step: "first-camp",
  };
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

// req: tgen.armies, tgen.faction, tgen.topography, tgen.advantage, tgen.score
export function canRoll(state: WizardState): boolean {
  switch (state.step) {
    case "topography":
      return chosenArmies(state) !== null && rollAgain(state.topography.rolls);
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
    case "pieces":
      return piecesComplete(state);
    default:
      return false;
  }
}

function ratingsOf(armies: Armies, rating: "invasion" | "maneuver"): Record<Side, number> {
  return { a: armies.a[rating], b: armies.b[rating] };
}

function rollTopography(state: WizardState, armies: Armies, dice: Dice): WizardState {
  const rolls = [...state.topography.rolls, contest(dice, ratingsOf(armies, "invasion"))];
  const rolled = { ...state, topography: { rolls, battlefield: null } };
  const options = battlefieldOptions(rolled);
  const only = options.length === 1 ? (options[0] as Topography) : null;
  return { ...rolled, topography: { rolls, battlefield: only } };
}

function applyRoll(state: WizardState, dice: Dice): WizardState {
  const armies = chosenArmies(state);
  if (!canRoll(state) || armies === null) {
    return state;
  }
  switch (state.step) {
    case "topography":
      return rollTopography(state, armies, dice);
    case "advantage": {
      const rolls = [...state.advantage.rolls, contest(dice, ratingsOf(armies, "maneuver"))];
      return { ...state, advantage: { rolls } };
    }
    default:
      return { ...state, score: { roll: dice, chosen: null } };
  }
}

function next(state: WizardState): WizardState {
  const index = WIZARD_STEPS.indexOf(state.step);
  const step = WIZARD_STEPS[index + 1];
  if (!canGoNext(state) || step === undefined) {
    return state;
  }
  return step === "pieces" ? { ...state, step, pieces: startingPieces(state) } : { ...state, step };
}

/** The step "Pieces": the battlefield, the score and the choices so far. */
export type PiecesStep = { topography: Topography; score: number; choices: PiecesChoices };

// req: tgen.pieces
export function piecesStep(state: WizardState): PiecesStep | null {
  const topography = state.topography.battlefield;
  const score = terrainScore(state);
  if (topography === null || score === null || state.pieces === null) {
    return null;
  }
  return { topography, score, choices: state.pieces };
}

function startingPieces(state: WizardState): PiecesChoices | null {
  const topography = state.topography.battlefield;
  const score = terrainScore(state);
  return topography === null || score === null ? null : startingChoices(topography, score);
}

// req: tgen.pieces, tgen.types
function piecesComplete(state: WizardState): boolean {
  const step = piecesStep(state);
  return step !== null && piecesProblem(step.topography, step.choices) === null;
}

// req: tgen.pieces
/** "Large pieces" offers 0 to half of all the pieces. */
export function largeOptions({ topography, score }: PiecesStep): number[] {
  return Array.from({ length: largeMost(topography, score) + 1 }, (_, i) => i);
}

// req: tgen.water
function changeWater(step: PiecesStep, water: "stream" | "coast", checked: boolean): PiecesChoices {
  const { topography, score, choices } = step;
  const box = water === "stream" ? streamBox : coastBox;
  if (!box(topography, score, choices).enabled) {
    return choices;
  }
  return withWater(topography, score, choices, checked ? water : null);
}

type KindAction = Extract<WizardAction, { type: "kind" }>;

// req: tgen.pieces, tgen.types
function changeKind(step: PiecesStep, action: KindAction): PiecesChoices {
  const { choices } = step;
  const allowed = allowedKinds(step.topography, choices, action.index);
  if (choices.pieces[action.index] === undefined || !allowed.includes(action.kind)) {
    return choices;
  }
  const changed: PieceChoice = { kind: action.kind };
  const pieces = choices.pieces.map((each, i) => (i === action.index ? changed : each));
  return { ...choices, pieces };
}

type PiecesAction = Extract<WizardAction, { type: "stream" | "coast" | "kind" | "large" | "pick" }>;

function changePieces(step: PiecesStep, action: PiecesAction): PiecesChoices {
  switch (action.type) {
    case "stream":
    case "coast":
      return changeWater(step, action.type, action.checked);
    case "kind":
      return changeKind(step, action);
    case "large":
      return largeOptions(step).includes(action.large)
        ? { ...step.choices, large: action.large }
        : step.choices;
    case "pick":
      return action.choices;
  }
}

// req: tgen.water, tgen.pieces, tgen.pick
function piecesReducer(state: WizardState, action: PiecesAction): WizardState {
  const step = piecesStep(state);
  return step === null ? state : { ...state, pieces: changePieces(step, action) };
}

type ArmyAction = Extract<WizardAction, { type: "faction" | "import" | "entry" | "army" }>;

function changedInput(input: ArmyInput, action: ArmyAction): ArmyInput {
  switch (action.type) {
    case "faction":
      return startingInput(action.faction);
    case "import":
      return startingInput(action.list.faction);
    case "entry":
      return withEntry(input, action.field, action.index);
    case "army":
      return input.type === "typed" ? { type: "typed", army: action.army } : input;
  }
}

// req: army.wizard
/** An import replaces the player's earlier one; another faction forgets it. */
function changedImports(imports: SideImports, action: ArmyAction): SideImports {
  const { [action.side]: kept, ...others } = imports;
  if (action.type === "import") {
    return { ...others, [action.side]: action.list };
  }
  if (action.type === "faction" && kept?.faction !== action.faction) {
    return others;
  }
  return imports;
}

// req: tgen.armies, tgen.faction, army.wizard
/** Changing the faction starts the player's fields anew; nothing changes after the first roll. */
function armyReducer(state: WizardState, action: ArmyAction): WizardState {
  if (armiesFixed(state)) {
    return state;
  }
  const input = changedInput(state.armies[action.side], action);
  const imports = changedImports(state.imports, action);
  return { ...state, armies: { ...state.armies, [action.side]: input }, imports };
}

// req: army.wizard
/** "List: <list name>" under the player's Faction: their import's, or else their list's. */
export function sideListName(state: WizardState, side: Side, listed?: string): string | undefined {
  return state.imports[side]?.name ?? listed;
}

// req: army.wizard
/** One `army.import` for each player with an import, the far player's first. */
export function wizardImportCommands(
  state: WizardState,
  seats: Record<Side, Seat>,
  newId: () => EntityId,
): ArmyImport[] {
  return SIDES.flatMap((side) => {
    const list = state.imports[side];
    return list === undefined ? [] : [armyImportCommand(seats[side], list, newId)];
  });
}

// req: tgen.open, tgen.armies, tgen.topography, tgen.advantage, tgen.score
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "faction":
    case "import":
    case "entry":
    case "army":
      return armyReducer(state, action);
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
    case "back":
    case "card":
    case "layout":
      return cardReducer(state, action);
    default:
      return state.step === "pieces" ? piecesReducer(state, action) : state;
  }
}

type CardAction = Extract<WizardAction, { type: "back" | "card" | "layout" }>;

// req: tgen.open, tgen.card
/** "Back" keeps the card; a card drawn or turned, or laid out again, replaces the layout. */
function cardReducer(state: WizardState, action: CardAction): WizardState {
  if (state.step !== "card") {
    return state;
  }
  switch (action.type) {
    case "back":
      return { ...state, step: "pieces" };
    case "card":
      return { ...state, card: action.card };
    case "layout":
      return state.card === null
        ? state
        : { ...state, card: { ...state.card, layout: action.layout } };
  }
}

// req: tgen.layout
/** The step "Pieces"' choices as the areas to lay out, the first `large` of them Large. */
export function layoutPieces(choices: PiecesChoices): LayoutPieces {
  const areas = choices.pieces.map((piece, index) => {
    if (piece.kind === null) {
      throw new Error(`Piece ${index + 1} has no type`);
    }
    const size = index < choices.large ? ("large" as const) : ("small" as const);
    return { kind: piece.kind, size };
  });
  return { areas, water: choices.water };
}

// req: tgen.place
/** The layout "Place terrain" places, or null while it is disabled. */
export function placeable(state: WizardState): readonly LaidOutPiece[] | null {
  return state.step === "card" ? (state.card?.layout ?? null) : null;
}

// req: tgen.topography, tgen.advantage
/** Each player's die and score in a roll. */
export function contestLines(roll: Contest, names: SideNames): string[] {
  return SIDES.map(
    (side, index) =>
      `${names[side]} rolled ${roll.dice[index]}, for a score of ${roll.scores[side]}.`,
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
    `${state.names[won.side]} has the tactical advantage, with a score of ${won.score}.`,
    ...flankMarches(state).map((side) => `${state.names[side]} may make a flank march.`),
  ];
}
