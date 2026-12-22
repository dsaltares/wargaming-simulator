import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { pastePlan } from "#/logic/clipboard.ts";
import type { TroopSpec } from "#/logic/triumph/troop-form.ts";
import { troopRow } from "#/logic/triumph/troop-row.ts";
import type { AddUnitStores } from "#/shell/add-unit.ts";

// req: troop.add, troop.add-place
/**
 * Applies one `table.paste` of the troops' row about the camera's focus and makes the new units
 * the only selection; returns false, applying nothing, when the table has no room.
 */
export function addTroopsAtFocus(
  { store, camera, selection }: AddUnitStores,
  troops: TroopSpec,
  newId: () => EntityId = nanoid,
): boolean {
  const { focus } = camera.getParams();
  const at = { x: roundMm(focus.x), y: roundMm(focus.y) };
  const args = pastePlan(store.getState(), troopRow(troops), at, newId);
  if (args === "no-room") {
    return false;
  }
  const result = store.dispatch({ type: "table.paste", args });
  if (result.ok) {
    const ids = args.units.map(({ unit }) => unit.id);
    selection.dispatch({ type: "pasted", selection: { kind: "units", ids } });
  }
  return result.ok;
}
