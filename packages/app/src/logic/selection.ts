import type { EntityId } from "@wargaming/core/model/ids.ts";

/** The selected stands' IDs, in the order they were selected: view state, never game state. */
export type Selection = readonly EntityId[];

export type SelectionEvent =
  /** A left click without Ctrl: on a stand, or on empty table (`standId` null). */
  | { type: "click"; standId: EntityId | null; shift: boolean }
  /** A left drag of a stand started: the stand joins the selection as `drag.move` says. */
  | { type: "grabbed"; standId: EntityId; shift: boolean }
  | { type: "escape" }
  | { type: "added"; standId: EntityId }
  /** The game state changed: `stateIds` are the stands it still has. */
  | { type: "pruned"; stateIds: readonly EntityId[] };

export const NOTHING_SELECTED: Selection = [];

/** The next selection; the same array when nothing changed. */
export function reduceSelection(selection: Selection, event: SelectionEvent): Selection {
  switch (event.type) {
    case "click":
      return event.shift
        ? toggle(selection, event.standId)
        : only(selection, event.standId ?? undefined);
    case "grabbed":
      return grab(selection, event.standId, event.shift);
    case "escape":
      // req: select.click
      return only(selection, undefined);
    case "added":
      return only(selection, event.standId);
    case "pruned":
      return prune(selection, event.stateIds);
  }
}

// req: select.click
function only(selection: Selection, standId: EntityId | undefined): Selection {
  const next = standId === undefined ? NOTHING_SELECTED : [standId];
  return sameIds(selection, next) ? selection : next;
}

// req: select.toggle
function toggle(selection: Selection, standId: EntityId | null): Selection {
  if (standId === null) {
    return selection;
  }
  return selection.includes(standId)
    ? selection.filter((id) => id !== standId)
    : [...selection, standId];
}

// req: drag.move
function grab(selection: Selection, standId: EntityId, shift: boolean): Selection {
  if (selection.includes(standId)) {
    return selection;
  }
  return shift ? [...selection, standId] : only(selection, standId);
}

// req: select.highlight
function prune(selection: Selection, stateIds: readonly EntityId[]): Selection {
  const kept = new Set(stateIds);
  const next = selection.filter((id) => kept.has(id));
  return next.length === selection.length ? selection : next;
}

function sameIds(a: Selection, b: Selection): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
