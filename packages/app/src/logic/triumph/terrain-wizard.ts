import { itemAt } from "@wargaming/core/lists.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { ArmyImport } from "@wargaming/core/triumph/army-import.ts";
import { type Battle, SIDES, type Side } from "@wargaming/core/triumph/battle.ts";
import { type Contest, contest, type Dice, decided } from "@wargaming/core/triumph/setup.ts";
import { type ArmyInput, startingInput, withEntry } from "#/logic/triumph/army-fields.ts";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import type { LaidOutPiece, LayoutPieces } from "#/logic/triumph/terrain-layout.ts";
import type { PiecesChoices } from "#/logic/triumph/terrain-rules.ts";
import {
  changePieces,
  type PiecesAction,
  piecesComplete,
  startingPieces,
} from "./terrain-pieces.ts";
import {
  type Armies,
  advantage,
  armiesFixed,
  battlefieldOptions,
  chosenArmies,
  flankMarches,
  piecesStep,
  type SideFactions,
  type SideImports,
  scoreOptions,
  WIZARD_STEPS,
  type WizardAction,
  type WizardState,
} from "./terrain-wizard-state.ts";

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
  const only = options.length === 1 ? itemAt(options, 0) : null;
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

export function next(state: WizardState): WizardState {
  const index = WIZARD_STEPS.indexOf(state.step);
  const step = WIZARD_STEPS[index + 1];
  if (!canGoNext(state) || step === undefined) {
    return state;
  }
  return step === "pieces" ? { ...state, step, pieces: startingPieces(state) } : { ...state, step };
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
