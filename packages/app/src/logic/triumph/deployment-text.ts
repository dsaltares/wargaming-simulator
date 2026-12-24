import { gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import {
  type ArmyList,
  armyOf,
  type BattleCardCode,
  reserveOf,
} from "@wargaming/core/triumph/army.ts";
import {
  type Battle,
  type BattleStep,
  battleSteps,
  nextStep,
  SIDES,
  type Side,
  stepSide,
  withLateCamp,
} from "@wargaming/core/triumph/battle.ts";
import { SIDE_EDGES, type SideNames, sideNames, sidePlayers } from "./battle-edges.ts";
import { terrainCardsFit } from "./terrain-cards.ts";

export type DeploymentStep = Exclude<BattleStep, "done">;

/**
 * A deployment the "Deployment" card shows: the progress, the far and near players' names, and the
 * list of the player whose step it is.
 */
export type ShownDeployment = {
  battle: Battle & { step: DeploymentStep };
  names: SideNames;
  list: ArmyList | null;
};

export type DeploymentText = { step: number; heading: string; lines: string[] };

export type DeploymentAction = "done" | "late-camp" | "end" | "finish";

/** What the card's add buttons open "Add unit" with. */
export type DeploymentAdd = "camp" | "troops";

function stepSeat(game: GameState, battle: Battle): Seat | null {
  return sidePlayers(playersOf(game))?.[stepSide(battle)].seat ?? null;
}

// req: battle.card, army.card-camp
/** The deployment the card shows: Triumph! on its cards' table, two players or more, and a step that isn't `done`. */
export function deploymentShown(game: GameState): ShownDeployment | null {
  const { battle } = game;
  const names = sideNames(playersOf(game));
  if (battle === undefined || !isDeploymentStep(battle.step) || names === null) {
    return null;
  }
  if (!terrainCardsFit(gameOf(game), game.table).enabled) {
    return null;
  }
  const seat = stepSeat(game, battle);
  const list = seat === null ? null : (armyOf(game, seat)?.list ?? null);
  return { battle: { ...battle, step: battle.step }, names, list };
}

// req: player.add-field
/** The seat of the player whose deployment step the card shows, none at `first-turn`. */
export function deploymentSeat(game: GameState): Seat | null {
  const deployment = deploymentShown(game);
  if (deployment === null || deployment.battle.step === "first-turn") {
    return null;
  }
  return stepSeat(game, deployment.battle);
}

function isDeploymentStep(step: BattleStep): step is DeploymentStep {
  return step !== "done";
}

const HEADINGS: Readonly<Record<DeploymentStep, string>> = {
  "first-camp": "camp",
  "second-camp": "camp",
  centre: "centre troops",
  army: "all troops",
  rest: "remaining troops",
  "late-first-camp": "camp",
  "late-second-camp": "camp",
  "first-turn": "first turn",
};

const ORDER_OF_TROOPS =
  "battle line troops first, then other troops, then Skirmishers, and allies last.";
const NO_GARRISON = "Don't add a stand that garrisons your camp.";
const HOLD_BACK =
  "You may hold back up to 16 points of troops for a flank march, but none of your centre troops. Don't add them yet.";

function stepWords(step: DeploymentStep, edge: string, name: string): string {
  switch (step) {
    case "first-camp":
    case "second-camp":
      return `Place your camp in open terrain, touching the ${edge} edge and wholly in the centre third of the table.`;
    case "late-first-camp":
    case "late-second-camp":
      return `Place your camp in open terrain, touching the ${edge} edge anywhere along it.`;
    case "centre":
      return `Place at least 24 points of troops in the centre third of the table, within 8 MU of the ${edge} edge: ${ORDER_OF_TROOPS} ${NO_GARRISON}`;
    case "army":
      return `Place all your troops within 8 MU of the ${edge} edge, at least 24 points of them in the centre third of the table: ${ORDER_OF_TROOPS} ${NO_GARRISON}`;
    case "rest":
      return `Place the rest of your troops within 8 MU of the ${edge} edge. ${NO_GARRISON}`;
    case "first-turn":
      return `Both armies are deployed. ${name} takes the first turn.`;
  }
}

const CAMP_STEPS: ReadonlySet<DeploymentStep> = new Set([
  "first-camp",
  "second-camp",
  "late-first-camp",
  "late-second-camp",
]);

const TROOP_STEPS: ReadonlySet<DeploymentStep> = new Set(["centre", "army", "rest"]);

// req: battle.flank
function flankLines({ battle, names }: ShownDeployment, side: Side): string[] {
  if (battle.step === "first-turn") {
    const advantagedFirst = [battle.advantage, ...SIDES.filter((s) => s !== battle.advantage)];
    return advantagedFirst
      .filter((each) => battle.flankMarches.includes(each))
      .map((each) => `${names[each]} may place a flank march in their first turn.`);
  }
  return TROOP_STEPS.has(battle.step) && battle.flankMarches.includes(side) ? [HOLD_BACK] : [];
}

const CAMP_CARD_LINES: readonly { card: BattleCardCode; line: string; late: boolean }[] = [
  { card: "NC", line: 'Your list has No Camp: click "Done" without placing one.', late: true },
  {
    card: "SW",
    line: "Your list has a Standard Wagon: you may place it with your centre troops instead, as a camp 4 to 6 MU wide and 2 MU deep.",
    late: true,
  },
  {
    card: "PT",
    line: "Your list has Pack Train and Herds: you may place your camp later.",
    late: false,
  },
];

// req: army.card-camp
function campLines({ battle, list }: ShownDeployment): string[] {
  if (list === null || !CAMP_STEPS.has(battle.step)) {
    return [];
  }
  const late = battle.step === "late-first-camp" || battle.step === "late-second-camp";
  return CAMP_CARD_LINES.filter(({ card }) => list.cards.includes(card))
    .filter((each) => each.late || !late)
    .map(({ line }) => line);
}

// req: battle.card, battle.text, battle.flank, army.card-camp
/** "Step <n> of 6", the heading and the lines the card reads for its step. */
export function deploymentText(deployment: ShownDeployment): DeploymentText {
  const { battle, names } = deployment;
  const side = stepSide(battle);
  const name = names[side];
  return {
    step: battleSteps(battle).indexOf(battle.step) + 1,
    heading: `${name}: ${HEADINGS[battle.step]}`,
    lines: [
      stepWords(battle.step, SIDE_EDGES[side], name),
      ...campLines(deployment),
      ...flankLines(deployment, side),
    ],
  };
}

// req: battle.advance, battle.late-camp
/** The card's buttons, in order: "Finish" alone at `first-turn`. */
export function deploymentActions(step: DeploymentStep): DeploymentAction[] {
  if (step === "first-turn") {
    return ["finish"];
  }
  return step === "first-camp" || step === "second-camp"
    ? ["done", "late-camp", "end"]
    : ["done", "end"];
}

// req: battle.advance, battle.late-camp
/** The `battle` an action sets. */
export function battleAfter(battle: Battle, action: DeploymentAction): Battle {
  switch (action) {
    case "done":
      return { ...battle, step: nextStep(battle) };
    case "late-camp":
      return withLateCamp(battle);
    case "end":
    case "finish":
      return { ...battle, step: "done" };
  }
}

// req: battle.add
/** The card's add button at its step: "Add camp…" at camp steps, "Add troops…" at troop steps. */
export function deploymentAdd(step: DeploymentStep): DeploymentAdd | null {
  if (CAMP_STEPS.has(step)) {
    return "camp";
  }
  return TROOP_STEPS.has(step) ? "troops" : null;
}

// req: army.card
/** The player "Place troops…" scrolls to: at a troop step, the step's player while they have a reserve. */
export function placeTroopsSeat(game: GameState): Seat | null {
  const deployment = deploymentShown(game);
  if (deployment === null || !TROOP_STEPS.has(deployment.battle.step)) {
    return null;
  }
  const seat = deploymentSeat(game);
  return seat !== null && reserveOf(game, seat).length > 0 ? seat : null;
}
