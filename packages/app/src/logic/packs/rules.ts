import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { type GameId, gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { ArmyTakeOff } from "@wargaming/core/triumph/army-take-off.ts";
import type { Selection } from "#/logic/selection.ts";
import { deploymentSeat } from "#/logic/triumph/deployment-text.ts";
import { withoutSecondGenerals } from "#/logic/triumph/generals.ts";
import { deploymentTakeOff } from "#/logic/triumph/take-off.ts";

type PastedUnits = TablePasteArgs["units"];

type PackRules = {
  /** The copies a paste adds, changed to be legal in the game. */
  pasted(game: GameState, units: PastedUnits): PastedUnits;
  /** The seat whose turn it is to place units; null when any may. */
  placingSeat(game: GameState): Seat | null;
  /** What Delete applies instead of removing the selection; null when it removes it. */
  takeOff(selection: Selection, game: GameState): ArmyTakeOff | null;
};

const PACK_RULES: Readonly<Record<GameId, PackRules>> = {
  generic: { pasted: (_, units) => units, placingSeat: () => null, takeOff: () => null },
  triumph: {
    pasted: withoutSecondGenerals,
    placingSeat: deploymentSeat,
    takeOff: deploymentTakeOff,
  },
};

export function rulesOf(game: GameState): PackRules {
  return PACK_RULES[gameOf(game)];
}
