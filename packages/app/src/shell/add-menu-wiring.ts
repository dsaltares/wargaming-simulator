import type { Seat } from "@wargaming/core/model/seat.ts";
import { playerChoice } from "#/logic/player-field.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import { deploymentShown } from "#/logic/triumph/deployment-text.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import type { UnitSpec } from "#/logic/unit-form.ts";
import { defaultUnitName } from "#/logic/unit-names.ts";
import { useGame } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import { startDrawing } from "#/renderer/terrain-store.ts";
import { useUnits, useUnitsChoice } from "#/renderer/units-store-hooks.ts";
import type { AddMenuProps } from "./add-menu.tsx";
import { addTerrainAtFocus } from "./add-terrain.ts";
import { addUnitAtFocus, warnNoRoom } from "./add-unit.ts";
import type { AppStores } from "./app-stores.ts";
import { addTroopsInPlace } from "./triumph/add-troops.ts";

// req: unit.add-place, unit.no-room, online.disconnected
function addUnitOrWarn(
  stores: Pick<AppStores, "store" | "camera" | "selection">,
  unit: UnitSpec,
): void {
  if (!addUnitAtFocus(stores, unit)) {
    warnNoRoom(stores.store);
  }
}

// req: troop.add, troop.add-place, camp.add-place, online.disconnected
function addTroopsOrWarn(
  stores: Pick<AppStores, "store" | "camera" | "selection">,
  adds: TroopOrCamp,
): void {
  if (!addTroopsInPlace(stores, adds)) {
    warnNoRoom(stores.store);
  }
}

// req: unit.add-place, troop.add, player.add-field, gallery.place, gallery.path, terrain-mode.switch
/**
 * Everything the "Add" menu offers and does. Adding a unit or troops keeps the chosen player and
 * leaves terrain mode first.
 */
export function useAddMenu(stores: AppStores): AddMenuProps {
  const { store, terrain, units, lastPlayer } = stores;
  const beforeAdding = (seat: Seat) => {
    lastPlayer.setSeat(seat);
    switchTerrainMode(stores, { on: false });
  };
  return {
    unit: {
      opener: stores.addUnit,
      defaultName: () => defaultUnitName(store.getState()),
      playerChoice: () => playerChoice(store.getState(), lastPlayer.getSeat()),
      onAdd: (unit) => {
        beforeAdding(unit.player);
        addUnitOrWarn(stores, unit);
      },
      onAddTroops: (adds) => {
        beforeAdding(adds.player);
        addTroopsOrWarn(stores, adds);
      },
    },
    terrain: {
      enter: () => switchTerrainMode(stores, { on: true }),
      onAdd: (piece) => addTerrainAtFocus(stores, piece),
      onDraw: (kind, width) => startDrawing(terrain, kind, width),
    },
    units: useUnits(units),
    unitsChoice: useUnitsChoice(units),
    pack: usePack(store),
    deploying: useGame(store, (game) => deploymentShown(game) !== null),
  };
}
