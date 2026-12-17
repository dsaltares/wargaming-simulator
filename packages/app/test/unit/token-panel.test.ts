import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import type { Selection } from "#/logic/selection.ts";
import { panelUnit, type TokenRow, tokenRows } from "#/logic/token-panel.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const [S1 = "", S2 = ""] = REGIMENT_STAND_IDS;

const units = (...ids: string[]): Selection => ({ kind: "units", ids });
const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

/** Stands `A`, `B` and `C`, each alone in its unit, the units carrying the given tokens. */
function threeUnits(...tokens: (UnitToken[] | undefined)[]): GameState {
  const game = tableWith(
    standAt("A", SQUARE_25, 0),
    standAt("B", SQUARE_25, -200),
    standAt("C", SQUARE_25, 200),
  );
  return {
    ...game,
    units: game.units.map((unit, i) => {
      const own = tokens[i];
      return own === undefined ? unit : { ...unit, tokens: own };
    }),
  };
}

function withTokens(game: GameState, tokens: UnitToken[]): GameState {
  return { ...game, units: game.units.map((unit) => ({ ...unit, tokens })) };
}

function row(rows: TokenRow[], kind: TokenRow["kind"]): TokenRow {
  const found = rows.find((each) => each.kind === kind);
  if (found === undefined) {
    throw new Error(`No ${kind} row`);
  }
  return found;
}

describe("the Tokens panel's unit", () => {
  it("[token.panel-unit#none] is none with nothing selected, and the unit once it is selected", () => {
    const game = newGame();

    expect(panelUnit(units(), game)).toBeNull();
    expect(panelUnit(units(NEW_GAME_UNIT_ID), game)?.name).toBe("Unit 1");
  });

  it("[token.panel-unit#two] is none with two units selected", () => {
    const game = threeUnits();
    const [a, b] = game.units.map(({ id }) => id);

    expect(panelUnit(units(a ?? "", b ?? ""), game)).toBeNull();
    expect(panelUnit(stands("A", "B"), game)).toBeNull();
  });

  it("[token.panel-unit#none] is the unit of selected stands that all belong to it", () => {
    const game = regimentOfSeven();

    expect(panelUnit(stands(S1, S2), game)?.id).toBe(REGIMENT_UNIT_ID);
    expect(panelUnit(stands(), game)).toBeNull();
  });
});

describe("the Tokens panel's rows", () => {
  it("[token.panel-rows#add-remove] gives a row per kind in catalogue order, with counts and next counts", () => {
    const game = withTokens(newGame(), [{ kind: "pinned", count: 1 }]);
    const rows = tokenRows(game.units[0] ?? null, game.units);

    expect(rows.map(({ kind }) => kind)).toEqual([
      "activated",
      "pinned",
      "suppressed",
      "shaken",
      "disordered",
      "fleeing",
      "charged",
      "engaged",
      "overwatch",
      "hidden",
      "fatigue",
      "objective",
    ]);
    expect(row(rows, "pinned")).toMatchObject({
      count: 1,
      addCount: 2,
      removeCount: 0,
      canAdd: true,
      canRemove: true,
    });
    expect(row(rows, "activated")).toMatchObject({ count: 0, canAdd: true, canRemove: false });
  });

  it("[token.panel-unit#none] disables every Add and Remove without a panel unit", () => {
    const game = withTokens(newGame(), [{ kind: "pinned", count: 3 }]);
    const rows = tokenRows(null, game.units);

    expect(rows.every(({ count, canAdd, canRemove }) => count === 0 && !canAdd && !canRemove)).toBe(
      true,
    );
  });

  it("[token.panel-rows#cap] disables Add at 99 and keeps Remove enabled", () => {
    const game = withTokens(newGame(), [{ kind: "pinned", count: 99 }]);

    expect(row(tokenRows(game.units[0] ?? null, game.units), "pinned")).toMatchObject({
      count: 99,
      canAdd: false,
      canRemove: true,
      removeCount: 98,
    });
  });

  it("[token.panel-clear#clear] enables Clear for a kind any unit has, whatever is selected", () => {
    const game = threeUnits(
      [
        { kind: "activated", count: 1 },
        { kind: "pinned", count: 2 },
      ],
      [{ kind: "activated", count: 1 }],
      [{ kind: "shaken", count: 1 }],
    );
    const canClear = (unit: GameState["units"][number] | null) =>
      tokenRows(unit, game.units)
        .filter((each) => each.canClear)
        .map(({ kind }) => kind);

    expect(canClear(null)).toEqual(["activated", "pinned", "shaken"]);
    expect(canClear(game.units[1] ?? null)).toEqual(["activated", "pinned", "shaken"]);
  });
});
