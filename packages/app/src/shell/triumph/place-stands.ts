import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { armyPlaceArgs, type Placing } from "#/logic/triumph/army-place.ts";
import type { AddUnitStores } from "#/shell/add-unit.ts";
import { dispatchUnits } from "./dispatch-units.ts";

// req: army.place-button, army.place-where, army.place-as
/**
 * Applies one `army.place` of the stands in their row and makes the new units the only selection;
 * returns false, applying nothing, when the table has no room.
 */
export function placeStands(
  { store, camera, selection }: AddUnitStores,
  placing: Placing,
  newId: () => EntityId = nanoid,
): boolean {
  const args = armyPlaceArgs(store.getState(), placing, camera.getParams().focus, newId);
  if (args === "no-room") {
    return false;
  }
  return dispatchUnits({ store, selection }, { type: "army.place", args });
}
