import type { StandsRemove } from "@wargaming/core/commands/stands-remove.ts";
import type { UnitsRemove } from "@wargaming/core/commands/units-remove.ts";
import type { Selection } from "./selection.ts";

// req: delete.selected
/** Keys that delete the selection, read by the character they produce (`KeyboardEvent.key`). */
const DELETE_KEYS: ReadonlySet<string> = new Set(["Delete", "Backspace"]);

export function isDeleteKey(key: string): boolean {
  return DELETE_KEYS.has(key);
}

// req: delete.selected
/**
 * The one command that deletes the selection: `units.remove` naming every selected unit, or
 * `stands.remove` naming every selected stand; null with nothing selected or a token selection.
 */
export function removeSelected(selection: Selection): UnitsRemove | StandsRemove | null {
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
      return null;
  }
}
