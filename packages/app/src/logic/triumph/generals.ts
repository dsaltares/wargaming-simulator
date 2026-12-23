import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { type Troop, withGeneral } from "@wargaming/core/triumph/troop.ts";

type PastedUnit = TablePasteArgs["units"][number];

// req: troop.paste-general
/** The copies, each general made ordinary when its player has one in the game or earlier copies. */
export function withoutSecondGenerals(game: GameState, units: readonly PastedUnit[]): PastedUnit[] {
  const led = seatsWithGenerals(game);
  return units.map(({ unit, stands }) => {
    const seat = seatOfUnit(unit);
    return {
      unit,
      stands: stands.map((stand) => {
        if (!isGeneral(stand)) {
          return stand;
        }
        if (led.has(seat)) {
          return withGeneral(stand, false);
        }
        led.add(seat);
        return stand;
      }),
    };
  });
}

function seatsWithGenerals(game: GameState): Set<Seat> {
  const generals = new Set(game.stands.filter(isGeneral).map(({ id }) => id));
  return new Set(
    game.units.filter(({ standIds }) => standIds.some((id) => generals.has(id))).map(seatOfUnit),
  );
}

function isGeneral(stand: Stand): stand is Stand & { troop: Troop } {
  return stand.troop?.general === true;
}
