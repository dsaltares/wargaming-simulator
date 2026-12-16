import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import { findFreeSpot } from "@wargaming/core/model/placement.ts";
import { nanoid } from "nanoid";
import { defaultUnitName } from "#/logic/unit-names.ts";
import type { CameraStore } from "#/renderer/camera-store.ts";
import type { SelectionStore } from "#/renderer/selection-store.ts";

const LONE_STAND_FORMATION = { type: "skirmish", chain: 25, spread: 229 } as const;

export const NO_FREE_SPACE_MESSAGE = "No free space on the table for this stand.";

type AddStandStores = { store: GameStore; camera: CameraStore; selection: SelectionStore };

// req: add.place, unit.default-name
/**
 * Adds a stand with `base`, facing 0, at the camera's focus or the nearest free spot, alone in a
 * new skirmish unit with the default name, and selects it alone. Returns false, applying nothing,
 * when no spot on the table is free.
 */
export function addStandAtFocus({ store, camera, selection }: AddStandStores, base: Base): boolean {
  const { focus } = camera.getParams();
  const from = { x: roundMm(focus.x), y: roundMm(focus.y) };
  const position = findFreeSpot(store.getState(), base, 0, from);
  if (position === null) {
    return false;
  }
  const id = nanoid();
  const unit = {
    id: nanoid(),
    name: defaultUnitName(store.getState()),
    formation: LONE_STAND_FORMATION,
    standIds: [id],
  };
  const result = store.dispatch({
    type: "unit.add",
    args: { unit, stands: [{ id, base, position, facing: 0 }] },
  });
  if (result.ok) {
    selection.dispatch({ type: "added", unitId: unit.id });
  }
  return result.ok;
}
