import { closeOrderUnitHolding } from "#/model/formation.ts";
import type { GameState, Stand } from "#/model/game-state.ts";
import type { EntityId } from "#/model/ids.ts";
import { type CommandResult, commandError } from "./command-result.ts";

type FreeStand = { stand: Stand } | { invalid: CommandResult };

// req: state.command-errors, state.close-order
/** The stand, which must be in the game and free to move on its own. */
export function freeStand(state: GameState, standId: EntityId): FreeStand {
  const stand = state.stands.find(({ id }) => id === standId);
  if (stand === undefined) {
    return { invalid: commandError("stand-not-found", `No stand with ID ${standId}`) };
  }
  return closeOrderUnitHolding(state, standId) === undefined
    ? { stand }
    : {
        invalid: commandError("stand-in-close-order", `Stand ${standId} is held in close order`),
      };
}
