import type { GameStore } from "@wargaming/core/game-store.ts";
import { placeNewUnit } from "@wargaming/core/model/placement.ts";
import { nanoid } from "nanoid";
import { newUnitLayout, type UnitSpec, unitAddArgs } from "#/logic/unit-form.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

export const NO_ROOM_MESSAGE = "No free space on the table for this unit.";

export type AddUnitStores = { store: GameStore; camera: CameraStore; selection: SelectionStore };

// req: unit.add-place, unit.no-room
/** Returns false, applying nothing, when the table has no room. */
export function addUnitAtFocus(
  { store, camera, selection }: AddUnitStores,
  unit: UnitSpec,
): boolean {
  const args = unitAddArgs(unit, newUnitLayout(unit, camera.getParams().focus), nanoid);
  const stands = placeNewUnit(store.getState(), args.unit, args.stands);
  if (stands === null) {
    return false;
  }
  const result = store.dispatch({ type: "unit.add", args: { unit: args.unit, stands } });
  if (result.ok) {
    selection.dispatch({ type: "added", unitId: args.unit.id });
  }
  return result.ok;
}
