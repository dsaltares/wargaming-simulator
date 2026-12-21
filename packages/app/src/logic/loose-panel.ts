import type { GameState, Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import {
  type LooseKind,
  type LooseToken,
  MAX_LOOSE_NUMBER,
} from "@wargaming/core/model/loose-tokens.ts";
import { roundedOntoTable } from "./path-draw.ts";
import type { Selection } from "./selection.ts";

// req: loose.panel-add, clip.numbers
/** The numbers the game's objectives have. */
export function objectiveNumbers(game: GameState): Set<number> {
  return new Set(
    (game.looseTokens ?? []).flatMap(({ kind, number }) =>
      kind === "objective" && number !== undefined ? [number] : [],
    ),
  );
}

// req: loose.panel-add, clip.numbers
/** The lowest number from 1 to 99 not in `taken`, or undefined when all are taken. */
export function nextObjectiveNumber(taken: ReadonlySet<number>): number | undefined {
  for (let number = 1; number <= MAX_LOOSE_NUMBER; number++) {
    if (!taken.has(number)) {
      return number;
    }
  }
  return undefined;
}

// req: loose.panel-add
/** The `loose.add` args for a new token of `kind` at the focus, rounded and clamped onto the table. */
export function addLooseArgs(
  kind: LooseKind,
  focus: PlanePoint,
  table: Table,
  id: EntityId,
  game: GameState,
): { token: LooseToken } {
  const position = roundedOntoTable(focus, table);
  const number = kind === "objective" ? nextObjectiveNumber(objectiveNumbers(game)) : undefined;
  return { token: number === undefined ? { id, kind, position } : { id, kind, position, number } };
}

export type NumberRow = {
  /** The token's number, undefined when it has none. */
  number: number | undefined;
  lowerNumber: number;
  raiseNumber: number;
  canLower: boolean;
  canRaise: boolean;
};

// req: loose.panel-number
/** The selected loose token when exactly one is selected, else null. */
export function selectedLooseToken(selection: Selection, game: GameState): LooseToken | null {
  const [id] = selection.ids;
  if (selection.kind !== "loose" || selection.ids.length !== 1) {
    return null;
  }
  return game.looseTokens?.find((token) => token.id === id) ?? null;
}

// req: loose.panel-number
/** The Number row of a token: one less or one more, the ends disabled. */
export function numberRow(token: LooseToken): NumberRow {
  const number = token.number ?? 0;
  return {
    number: token.number,
    lowerNumber: number - 1,
    raiseNumber: number + 1,
    canLower: number > 0,
    canRaise: number < MAX_LOOSE_NUMBER,
  };
}
