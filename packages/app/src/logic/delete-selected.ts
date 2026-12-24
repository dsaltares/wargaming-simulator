import type { LooseRemove } from "@wargaming/core/commands/loose-remove.ts";
import type { StandsRemove } from "@wargaming/core/commands/stands-remove.ts";
import type { UnitsRemove } from "@wargaming/core/commands/units-remove.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { ArmyTakeOff } from "@wargaming/core/triumph/army-take-off.ts";
import type { Selection } from "./selection.ts";
import { deploymentTakeOff } from "./triumph/take-off.ts";

// req: delete.selected
/** Keys that delete the selection, read by the character they produce (`KeyboardEvent.key`). */
const DELETE_KEYS: ReadonlySet<string> = new Set(["Delete", "Backspace"]);

export function isDeleteKey(key: string): boolean {
  return DELETE_KEYS.has(key);
}

export type RemoveCommand = UnitsRemove | StandsRemove | LooseRemove;

// req: delete.selected, clip.cut
/**
 * The one command that removes the selection: `units.remove`, `stands.remove` or `loose.remove`
 * naming every selected unit, stand or loose token; null with nothing selected.
 */
export function removeCommand(selection: Selection): RemoveCommand | null {
  const ids = [...selection.ids];
  if (ids.length === 0) {
    return null;
  }
  switch (selection.kind) {
    case "units":
      return { type: "units.remove", args: { unitIds: ids } };
    case "stands":
      return { type: "stands.remove", args: { standIds: ids } };
    case "loose":
      return { type: "loose.remove", args: { tokenIds: ids } };
  }
}

// req: delete.selected, army.delete
/** What "Delete" and its keys apply: an `army.take-off` during the deployment of a listed army, else `removeCommand`. */
export function removeSelected(
  selection: Selection,
  game: GameState,
): RemoveCommand | ArmyTakeOff | null {
  return deploymentTakeOff(selection, game) ?? removeCommand(selection);
}
