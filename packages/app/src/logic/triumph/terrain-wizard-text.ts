import { SIDES } from "@wargaming/core/triumph/battle.ts";
import type { Contest } from "@wargaming/core/triumph/setup.ts";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import { advantage, flankMarches, type WizardState } from "./terrain-wizard-state.ts";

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
