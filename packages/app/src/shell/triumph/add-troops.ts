import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { roundMm } from "@wargaming/core/model/clamp.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { nanoid } from "nanoid";
import { pastePlan } from "#/logic/clipboard.ts";
import { campRow } from "#/logic/triumph/camp-row.ts";
import { deploymentPlace } from "#/logic/triumph/deployment-place.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import { specTroops, troopRow } from "#/logic/triumph/troop-row.ts";
import type { AddUnitStores } from "#/shell/add-unit.ts";

// req: troop.add-place, camp.add-place, battle.place-troops, battle.place-camp
/**
 * Applies one `table.paste` of the row, in its player's zone or on their edge while the
 * "Deployment" card shows, else about the camera's focus, and makes the new units the only
 * selection; returns false, applying nothing, when the table has no room.
 */
function pasteRow(
  { store, camera, selection }: AddUnitStores,
  row: TablePasteArgs,
  seat: Seat,
  newId: () => EntityId,
): boolean {
  const game = store.getState();
  const { focus } = camera.getParams();
  const place = deploymentPlace(game, seat, row, focus) ?? {
    row,
    target: { x: roundMm(focus.x), y: roundMm(focus.y) },
    keeps: undefined,
  };
  const args = pastePlan(game, place.row, place.target, newId, place.keeps);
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

// req: troop.add, troop.add-place, camp.add, camp.add-place, battle.place-troops, battle.place-camp
/** Adds the troops or the camp in their place; returns false when there is no room. */
export function addTroopsInPlace(
  stores: AddUnitStores,
  adds: TroopOrCamp,
  newId: () => EntityId = nanoid,
): boolean {
  const row = adds.kind === "troop" ? troopRow(specTroops(adds), adds.player) : campRow(adds);
  return pasteRow(stores, row, adds.player, newId);
}
