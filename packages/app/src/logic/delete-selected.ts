import type { StandsRemove } from "@wargaming/core/commands/stands-remove.ts";
import type { Selection } from "./selection.ts";

// req: delete.selected
/** Keys that delete the selection, read by the character they produce (`KeyboardEvent.key`). */
const DELETE_KEYS: ReadonlySet<string> = new Set(["Delete", "Backspace"]);

export function isDeleteKey(key: string): boolean {
  return DELETE_KEYS.has(key);
}

// req: delete.selected
/** The one `stands.remove` that deletes every selected stand, or null with nothing selected. */
export function removeSelected(selection: Selection): StandsRemove | null {
  if (selection.length === 0) {
    return null;
  }
  return { type: "stands.remove", args: { standIds: [...selection] } };
}
