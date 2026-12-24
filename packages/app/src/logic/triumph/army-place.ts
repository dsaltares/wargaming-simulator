import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { halfPointsOf, reserveOf } from "@wargaming/core/triumph/army.ts";
import type { ArmyPlace } from "@wargaming/core/triumph/army-place.ts";
import { TROOP_COSTS, type Troop, type TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { freeNamed, type PastedUnit, placedUnits } from "#/logic/clipboard.ts";
import { deploymentPlace } from "./deployment-place.ts";
import { troopRow } from "./troop-row.ts";

/** What "Place" or "Place as…" places: a player's stands in reserve, by ID, and the new type if any. */
export type Placing = { seat: Seat; standIds: readonly EntityId[]; type?: TroopTypeId };

// req: army.place-as
/** The troop as `type`: worth the greater of its worth and the type's cost, all else kept. */
export function troopAs(troop: Troop, type: TroopTypeId): Troop {
  const cost = TROOP_COSTS[type] * 2;
  const halfPoints = Math.max(halfPointsOf(troop), cost);
  const { halfPoints: _old, ...rest } = troop;
  return halfPoints === cost ? { ...rest, type } : { ...rest, type, halfPoints };
}

type ChosenStand = { id: EntityId; troop: Troop };

// req: army.place-button
/** The stands in the player's reserve with these IDs, in the order of the IDs. */
function chosenStands(game: GameState, { seat, standIds }: Placing): ChosenStand[] {
  const reserve = new Map(reserveOf(game, seat).map((stand) => [stand.id, stand.troop]));
  return standIds.flatMap((id) => {
    const troop = reserve.get(id);
    return troop === undefined ? [] : [{ id, troop }];
  });
}

// req: army.place-button
/** The row's units holding the chosen stands, which keep their IDs, each unit with a new ID. */
function withIds(
  units: readonly PastedUnit[],
  chosen: readonly ChosenStand[],
  newId: () => EntityId,
): PastedUnit[] {
  return units.flatMap(({ unit, stands }, index) => {
    const id = chosen[index]?.id;
    return id === undefined
      ? []
      : [
          {
            unit: { ...unit, id: newId(), standIds: [id] },
            stands: stands.map((stand) => ({ ...stand, id })),
          },
        ];
  });
}

// req: army.place-button, army.place-where, army.place-as
/**
 * The `army.place` args of the stands in a row of `troop.add` units, in the order given, centred
 * where `troop.add-place` or, while the "Deployment" card shows, `battle.place-troops` puts a row.
 * "no-room" when the table has no room for it.
 */
export function armyPlaceArgs(
  game: GameState,
  placing: Placing,
  focus: PlanePoint,
  newId: () => EntityId,
): ArmyPlace["args"] | "no-room" {
  const { seat, type } = placing;
  const chosen = chosenStands(game, placing);
  const row = troopRow(
    chosen.map(({ troop }) => (type === undefined ? troop : troopAs(troop, type))),
    seat,
  );
  const place = deploymentPlace(game, seat, row, focus) ?? {
    row,
    target: { x: roundMm(focus.x), y: roundMm(focus.y) },
    keeps: undefined,
  };
  const named = freeNamed(game, withIds(place.row.units, chosen, newId));
  const units = placedUnits(game, named, place.target, place.keeps);
  return units === null ? "no-room" : { units };
}
