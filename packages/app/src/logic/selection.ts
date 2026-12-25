import { closeOrderUnitHolding } from "@wargaming/core/model/formation.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { wheelTarget } from "./wheel.ts";

// req: select.click, loose.select
/** Selected units, stands or loose tokens, never mixed, in the order they were selected: view state. */
export type Selection = {
  readonly kind: "units" | "stands" | "loose";
  readonly ids: readonly EntityId[];
};

export type SelectionKind = Selection["kind"];

/** A stand under the pointer, and the unit that holds it. */
export type StandHit = { standId: EntityId; unitId: EntityId };

// req: loose.select
/** A loose token under the pointer, with no stand at that point. */
export type LooseHit = { looseId: EntityId };

export function unitHolding(state: GameState, standId: EntityId): Unit | undefined {
  return state.units.find(({ standIds }) => standIds.includes(standId));
}

export type SelectionEvent =
  /** A left click without Ctrl: on a stand or a loose token, or on empty table (`hit` null). */
  | { type: "click"; hit: StandHit | LooseHit | null; shift: boolean; alt: boolean }
  /** A left drag of a stand or token started: it joins the selection as `drag.move` says. */
  | { type: "grabbed"; hit: StandHit | LooseHit; shift: boolean; alt: boolean }
  /** A box was released over these stands, by unit in game order. */
  | { type: "boxed"; hits: readonly StandHit[]; shift: boolean; alt: boolean }
  | { type: "escape" }
  /** The game was replaced: nothing stays selected. */
  | { type: "cleared" }
  | { type: "added"; unitId: EntityId }
  /** A loose token was added from the Tokens panel: it is all that's selected. */
  | { type: "addedLoose"; looseId: EntityId }
  /** A unit was ungrouped: its new units are all that's selected. */
  | { type: "ungrouped"; unitIds: readonly EntityId[] }
  /** A paste: the pasted units or loose tokens are all that's selected. */
  | { type: "pasted"; selection: Selection }
  /** "Select all": every unit of the game, in `state.units` order. */
  | { type: "all"; unitIds: readonly EntityId[] }
  /** The game state changed: these are the units, stands and loose tokens it still has. */
  | {
      type: "pruned";
      unitIds: readonly EntityId[];
      standIds: readonly EntityId[];
      looseIds: readonly EntityId[];
    };

export const NOTHING_SELECTED: Selection = { kind: "units", ids: [] };

/** The next selection; the same object when nothing changed. */
export function reduceSelection(selection: Selection, event: SelectionEvent): Selection {
  switch (event.type) {
    case "click":
      return click(selection, event);
    case "grabbed":
      return grab(selection, event);
    case "boxed":
      return boxed(selection, event);
    case "escape":
      // req: select.click
      return only(selection, "units", undefined);
    case "cleared":
      // req: file.new-game
      return only(selection, "units", undefined);
    case "added":
      return only(selection, "units", event.unitId);
    case "addedLoose":
      // req: loose.panel-add
      return only(selection, "loose", event.looseId);
    case "ungrouped":
      // req: unit.ungroup-action
      return { kind: "units", ids: [...event.unitIds] };
    case "pasted":
      // req: clip.paste
      return { kind: event.selection.kind, ids: [...event.selection.ids] };
    case "all":
      // req: select.menu
      return { kind: "units", ids: [...event.unitIds] };
    case "pruned":
      return prune(selection, event);
  }
}

// req: select.click
// req: unit.group-order, loose.highlight
/**
 * The stands a selection covers, in selection order: every stand of each selected unit, in its
 * own order, or the selected stands.
 */
export function selectedStandIds(selection: Selection, state: GameState): EntityId[] {
  switch (selection.kind) {
    case "stands":
      return [...selection.ids];
    case "units":
      return selection.ids.flatMap(
        (unitId) => state.units.find(({ id }) => id === unitId)?.standIds ?? [],
      );
    case "loose":
      return [];
  }
}

// req: rotate.handle, rotate.keys, rotate.block-handle, rotate.block-keys
/** What the rotate handle and Q/E turn. */
export type TurnTarget =
  | { kind: "unit"; unitId: EntityId }
  | { kind: "units"; unitIds: readonly EntityId[] }
  | { kind: "stand"; standId: EntityId }
  | { kind: "none" };

export const NO_TURN: TurnTarget = { kind: "none" };

// req: rotate.handle, rotate.keys, rotate.block-handle, rotate.block-keys, loose.highlight
/**
 * Exactly one selected unit, several selected units facing the same way, or exactly one selected
 * stand not held in close order; else none.
 */
export function turnTarget(selection: Selection, state: GameState): TurnTarget {
  const [id] = selection.ids;
  if (id === undefined) {
    return NO_TURN;
  }
  if (selection.ids.length > 1) {
    const unitIds = wheelTarget(selection, state);
    return unitIds.length > 0 ? { kind: "units", unitIds } : NO_TURN;
  }
  switch (selection.kind) {
    case "units":
      return state.units.some((unit) => unit.id === id) ? { kind: "unit", unitId: id } : NO_TURN;
    case "stands": {
      const turnsAlone =
        state.stands.some((stand) => stand.id === id) && !closeOrderUnitHolding(state, id);
      return turnsAlone ? { kind: "stand", standId: id } : NO_TURN;
    }
    case "loose":
      return NO_TURN;
  }
}

// req: select.highlight
export function isStandSelected(
  selection: Selection,
  state: GameState,
  standId: EntityId,
): boolean {
  switch (selection.kind) {
    case "stands":
      return selection.ids.includes(standId);
    case "units": {
      const unit = unitHolding(state, standId);
      return unit !== undefined && selection.ids.includes(unit.id);
    }
    case "loose":
      return false;
  }
}

// req: loose.highlight
export function isLooseSelected(selection: Selection, looseId: EntityId): boolean {
  return selection.kind === "loose" && selection.ids.includes(looseId);
}

// req: loose.select
/** The kind and ID a press on `hit` picks: a token, or the stand with Alt, else its unit. */
function picked(
  hit: StandHit | LooseHit,
  { alt }: { alt: boolean },
): { kind: SelectionKind; id: EntityId } {
  if ("looseId" in hit) {
    return { kind: "loose", id: hit.looseId };
  }
  return alt ? { kind: "stands", id: hit.standId } : { kind: "units", id: hit.unitId };
}

// req: select.click, select.toggle
function click(selection: Selection, event: Extract<SelectionEvent, { type: "click" }>) {
  const { hit, shift, alt } = event;
  if (hit === null) {
    return shift ? selection : only(selection, "units", undefined);
  }
  const { kind, id } = picked(hit, { alt });
  return shift ? toggle(selection, kind, id) : only(selection, kind, id);
}

// req: select.click
function only(selection: Selection, kind: SelectionKind, id: EntityId | undefined): Selection {
  const next: Selection = { kind, ids: id === undefined ? [] : [id] };
  return sameSelection(selection, next) ? selection : next;
}

// req: select.toggle
function toggle(selection: Selection, kind: SelectionKind, id: EntityId): Selection {
  if (selection.kind !== kind) {
    return { kind, ids: [id] };
  }
  const ids = selection.ids.includes(id)
    ? selection.ids.filter((selected) => selected !== id)
    : [...selection.ids, id];
  return { kind, ids };
}

// req: drag.move
function grab(selection: Selection, event: Extract<SelectionEvent, { type: "grabbed" }>) {
  const { kind, id } = picked(event.hit, { alt: event.alt });
  if (selection.kind === kind && selection.ids.includes(id)) {
    return selection;
  }
  return event.shift ? toggle(selection, kind, id) : only(selection, kind, id);
}

// req: select.box-catch, loose.select
function boxed(selection: Selection, event: Extract<SelectionEvent, { type: "boxed" }>) {
  const kind: SelectionKind = event.alt ? "stands" : "units";
  const caught = event.hits.map((hit) => picked(hit, { alt: event.alt }).id);
  const ids = [...new Set(caught)];
  const next: Selection = { kind, ids };
  if (!event.shift) {
    return sameSelection(selection, next) ? selection : next;
  }
  if (selection.kind !== kind && (ids.length > 0 || selection.kind === "loose")) {
    return next;
  }
  if (ids.length === 0) {
    return selection;
  }
  const added = ids.filter((id) => !selection.ids.includes(id));
  return added.length === 0 ? selection : { kind, ids: [...selection.ids, ...added] };
}

const PRUNED_IDS = {
  units: "unitIds",
  stands: "standIds",
  loose: "looseIds",
} as const satisfies Record<SelectionKind, "unitIds" | "standIds" | "looseIds">;

// req: select.highlight, loose.select
function prune(selection: Selection, event: Extract<SelectionEvent, { type: "pruned" }>) {
  const kept = new Set(event[PRUNED_IDS[selection.kind]]);
  const ids = selection.ids.filter((id) => kept.has(id));
  return ids.length === selection.ids.length ? selection : { kind: selection.kind, ids };
}

function sameSelection(a: Selection, b: Selection): boolean {
  if (a.ids.length === 0 && b.ids.length === 0) {
    return true;
  }
  return (
    a.kind === b.kind && a.ids.length === b.ids.length && a.ids.every((id, i) => id === b.ids[i])
  );
}
