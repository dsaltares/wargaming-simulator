import type { LooseRemove } from "@wargaming/core/commands/loose-remove.ts";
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
 * The one command that deletes the selection: `units.remove`, `stands.remove` or `loose.remove`
 * naming every selected unit, stand or loose token; null with nothing selected.
 */
export function removeSelected(
  selection: Selection,
): UnitsRemove | StandsRemove | LooseRemove | null {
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
