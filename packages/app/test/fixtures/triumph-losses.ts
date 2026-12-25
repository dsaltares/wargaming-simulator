import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { okState, standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { armyOf, withArmy } from "@wargaming/core/triumph/army.ts";
import { troopBase } from "#/logic/triumph/troops.ts";
import { importSample, newTriumphGame } from "#test/fixtures/triumph-sample.ts";

export const LOST_CAMP_ID = "F".repeat(21);

/** A unit of "Spear" for "Player 2" at (0, -300). */
function player2Spear(game: GameState): GameState {
  const stand: Stand = {
    ...standAt("P".repeat(21), troopBase("spear"), 0, -300),
    troop: { type: "spear" },
  };
  return {
    ...game,
    stands: [...game.stands, stand],
    units: [
      ...game.units,
      { ...unitOf("Q".repeat(21), [stand.id], undefined, "Spear"), player: 2 },
    ],
  };
}

// req: army.lost-section
/**
 * The sample list imported for "Player 1", who has lost the general, both "Horde" and a Fortified
 * Camp; "Player 2" has one unit of "Spear" and has lost nothing.
 */
export function sampleWithLosses(): GameState {
  const game = okState(applyCommand(newTriumphGame(), importSample()));
  const army = armyOf(game, 1);
  if (army === undefined) {
    throw new Error("no army for Player 1");
  }
  const offTable = army.offTable.map((stand) =>
    stand.troop.general === true || stand.troop.type === "horde"
      ? { ...stand, place: "lost" as const }
      : stand,
  );
  const lostCamps = [{ id: LOST_CAMP_ID, camp: "fortified-camp" as const }];
  return player2Spear(withArmy(game, { ...army, offTable, lostCamps }));
}
