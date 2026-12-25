import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  MAX_TOKEN_COUNT,
  TOKEN_KINDS,
  type TokenKind,
  tokenCount,
} from "@wargaming/core/model/tokens.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { type Selection, unitHolding } from "./selection.ts";

// req: token.panel-unit, loose.select
/**
 * The unit the Tokens panel edits: the selected unit when exactly one is selected, or the unit of
 * the selected stands when they all belong to one; otherwise null.
 */
export function panelUnit(selection: Selection, game: GameState): Unit | null {
  switch (selection.kind) {
    case "units": {
      const [id] = selection.ids;
      return selection.ids.length === 1
        ? (game.units.find((unit) => unit.id === id) ?? null)
        : null;
    }
    case "stands": {
      const holders = new Set(selection.ids.map((standId) => unitHolding(game, standId)));
      const [only] = holders;
      return holders.size === 1 && only !== undefined ? only : null;
    }
    case "loose":
      return null;
  }
}

export type TokenRow = {
  kind: TokenKind;
  /** The panel unit's count of the kind; 0 without a panel unit. */
  count: number;
  addCount: number;
  removeCount: number;
  canAdd: boolean;
  canRemove: boolean;
  /** Whether any unit of the game has the kind, whatever is selected. */
  canClear: boolean;
};

// req: token.panel-rows, token.panel-clear, pack.tokens
/** A row per kind the pack offers or some unit has, in catalogue order. */
export function tokenRows(
  unit: Unit | null,
  units: readonly Unit[],
  offered: readonly TokenKind[],
): TokenRow[] {
  const shown = TOKEN_KINDS.filter(
    (kind) => offered.includes(kind) || units.some((other) => tokenCount(other, kind) > 0),
  );
  return shown.map((kind) => {
    const count = unit === null ? 0 : tokenCount(unit, kind);
    return {
      kind,
      count,
      addCount: count + 1,
      removeCount: count - 1,
      canAdd: unit !== null && count < MAX_TOKEN_COUNT,
      canRemove: count > 0,
      canClear: units.some((other) => tokenCount(other, kind) > 0),
    };
  });
}

export type WoundRow = {
  standId: EntityId;
  /** "Stand <n>", n counting from 1 in the unit's `standIds` order. */
  label: string;
  wounds: number;
  addWounds: number;
  removeWounds: number;
  canAdd: boolean;
  canRemove: boolean;
};

// req: token.panel-wounds, pack.tokens
/** Whether the panel shows the "Wounds" section: the pack has wounds or one of the rows does. */
export function showsWounds(
  rows: readonly WoundRow[],
  { packWounds }: { packWounds: boolean },
): boolean {
  return rows.length > 0 && (packWounds || rows.some(({ wounds }) => wounds > 0));
}

// req: token.panel-wounds
/** One row per stand of the panel unit, given its stands in `standIds` order. */
export function woundRows(stands: readonly Stand[]): WoundRow[] {
  return stands.map((stand, i) => {
    const wounds = stand.wounds ?? 0;
    return {
      standId: stand.id,
      label: `Stand ${i + 1}`,
      wounds,
      addWounds: wounds + 1,
      removeWounds: wounds - 1,
      canAdd: wounds < MAX_TOKEN_COUNT,
      canRemove: wounds > 0,
    };
  });
}
