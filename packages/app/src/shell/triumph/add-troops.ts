import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { nanoid } from "nanoid";
import { pastePlan } from "#/logic/clipboard.ts";
import { campRow } from "#/logic/triumph/camp-row.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import { troopRow } from "#/logic/triumph/troop-row.ts";
import type { AddUnitStores } from "#/shell/add-unit.ts";

// req: troop.add-place, camp.add-place
/**
 * Applies one `table.paste` of the row about the camera's focus and makes the new units the only
 * selection; returns false, applying nothing, when the table has no room.
 */
function pasteRowAtFocus(
  { store, camera, selection }: AddUnitStores,
  row: TablePasteArgs,
  newId: () => EntityId,
): boolean {
  const { focus } = camera.getParams();
  const at = { x: roundMm(focus.x), y: roundMm(focus.y) };
  const args = pastePlan(store.getState(), row, at, newId);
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

// req: troop.add, troop.add-place, camp.add, camp.add-place
/** Adds the troops or the camp about the camera's focus; returns false when there is no room. */
export function addTroopsAtFocus(
  stores: AddUnitStores,
  adds: TroopOrCamp,
  newId: () => EntityId = nanoid,
): boolean {
  const row = adds.kind === "troop" ? troopRow(adds) : campRow(adds);
  return pasteRowAtFocus(stores, row, newId);
}
