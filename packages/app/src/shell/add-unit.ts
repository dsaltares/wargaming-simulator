import type { GameStore } from "@wargaming/core/game-store.ts";
import { placeNewUnit } from "@wargaming/core/model/placement.ts";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { CANNOT_CHANGE_MESSAGE } from "#/logic/connection-message.ts";
import { newUnitLayout, type UnitSpec, unitAddArgs } from "#/logic/unit-form.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

export const NO_ROOM_MESSAGE = "No free space on the table for this unit.";

export type AddUnitStores = { store: GameStore; camera: CameraStore; selection: SelectionStore };

/** The stores of what adds units and says when there is no room for them. */
export type WarningAddStores = AddUnitStores & { store: AppliedStore };

// req: unit.no-room, online.disconnected
/**
 * Says there is no room, or that the game can't be changed now, with the shared store's own
 * message for it, which a refused command has shown already.
 */
export function warnNoRoom(store: Pick<AppliedStore, "canChange">): void {
  if (store.canChange()) {
    toast(NO_ROOM_MESSAGE);
  } else {
    toast(CANNOT_CHANGE_MESSAGE, { id: CANNOT_CHANGE_MESSAGE });
  }
}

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
