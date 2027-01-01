import { createGameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  isLooseSelected,
  isStandSelected,
  NOTHING_SELECTED,
  reduceSelection,
  type Selection,
  type SelectionEvent,
  selectedStandIds,
  turnTarget,
} from "#/logic/selection.ts";
import { createSelectionStore, followGame } from "#/renderer/selection-store.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const [S1 = "", S2 = "", S5 = ""] = [0, 1, 4].map((i) => REGIMENT_STAND_IDS[i]);

/** Stands `A`, `B` and `C` at (0, 0), (-200, 0) and (200, 0), each alone in its unit. */
const threeStands = tableWith(
  standAt("A", SQUARE_25, 0),
  standAt("B", SQUARE_25, -200),
  standAt("C", SQUARE_25, 200),
);

/** The ID of the unit holding the stand. */
function unitOf(game: GameState, standId: string): string {
  return game.units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
}

const units = (...ids: string[]): Selection => ({ kind: "units", ids });
const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

type Keys = { shift?: boolean; alt?: boolean };

function click(game: GameState, standId: string | null, keys: Keys = {}): SelectionEvent {
  const hit = standId === null ? null : { standId, unitId: unitOf(game, standId) };
  return { type: "click", hit, shift: keys.shift ?? false, alt: keys.alt ?? false };
}

/** The selection after each event in turn. */
function steps(start: Selection, ...events: SelectionEvent[]): Selection[] {
  const seen: Selection[] = [];
  let selection = start;
  for (const event of events) {
    selection = reduceSelection(selection, event);
    seen.push(selection);
  }
  return seen;
}

describe("reduceSelection", () => {
  const [unitA, unitB, unitC] = ["A", "B", "C"].map((id) => unitOf(threeStands, id));

  it("[select.click#select] a click makes the stand's unit the only selected one", () => {
    expect(reduceSelection(units(unitB ?? ""), click(threeStands, "A"))).toEqual(
      units(unitA ?? ""),
    );
  });

  it("[select.click#select] clicking the only selected unit keeps the same selection", () => {
    const selection = units(unitA ?? "");
    expect(reduceSelection(selection, click(threeStands, "A"))).toBe(selection);
  });

  it("[select.click#empty] a click on empty table clears the selection", () => {
    const selection = units(unitA ?? "", unitB ?? "");
    expect(reduceSelection(selection, click(threeStands, null)).ids).toEqual([]);
  });

  it("[select.click#escape] Escape clears the selection", () => {
    expect(reduceSelection(stands("A"), { type: "escape" }).ids).toEqual([]);
  });

  it("[select.click#escape] Escape with nothing selected keeps the same selection", () => {
    expect(reduceSelection(NOTHING_SELECTED, { type: "escape" })).toBe(NOTHING_SELECTED);
  });

  it("[select.click#unit] clicking one stand of a regiment selects the regiment", () => {
    const regiment = regimentOfSeven();
    expect(reduceSelection(NOTHING_SELECTED, click(regiment, S5))).toEqual(units(REGIMENT_UNIT_ID));
  });

  it("[select.click#alt] Alt+click selects the stand alone", () => {
    const regiment = regimentOfSeven();
    expect(reduceSelection(units(REGIMENT_UNIT_ID), click(regiment, S5, { alt: true }))).toEqual(
      stands(S5),
    );
  });

  it("[select.toggle#add-remove] Shift+click adds and removes units, in selection order", () => {
    const shift = { shift: true };
    expect(
      steps(
        NOTHING_SELECTED,
        click(threeStands, "A"),
        click(threeStands, "B", shift),
        click(threeStands, "C", shift),
        click(threeStands, "A", shift),
      ).map(({ ids }) => ids),
    ).toEqual([[unitA], [unitA, unitB], [unitA, unitB, unitC], [unitB, unitC]]);
  });

  it("[select.toggle#empty] Shift+click on empty table leaves the selection", () => {
    const selection = units(unitA ?? "");
    expect(reduceSelection(selection, click(threeStands, null, { shift: true }))).toBe(selection);
  });

  it("[select.toggle#stands] Alt+Shift+click builds a stand selection, replacing the unit", () => {
    const regiment = regimentOfSeven();
    const altShift = { alt: true, shift: true };
    expect(
      steps(
        units(REGIMENT_UNIT_ID),
        click(regiment, S1, altShift),
        click(regiment, S2, altShift),
        click(regiment, S1, altShift),
      ),
    ).toEqual([stands(S1), stands(S1, S2), stands(S2)]);
  });

  it("[select.toggle#stands] Shift+click on a unit replaces a stand selection", () => {
    expect(reduceSelection(stands("A", "B"), click(threeStands, "C", { shift: true }))).toEqual(
      units(unitC ?? ""),
    );
  });

  it("[select.highlight#removed-unit] prunes units the game no longer has", () => {
    const selection = units(unitA ?? "", unitB ?? "");
    const pruned = {
      type: "pruned",
      unitIds: [unitB ?? ""],
      standIds: ["B"],
      looseIds: [],
    } as const;
    expect(reduceSelection(selection, pruned)).toEqual(units(unitB ?? ""));
  });

  it("[select.highlight#removed] prunes stands the game no longer has", () => {
    const pruned = {
      type: "pruned",
      unitIds: [REGIMENT_UNIT_ID],
      standIds: [S1],
      looseIds: [],
    } as const;
    expect(reduceSelection(stands(S1, S2), pruned)).toEqual(stands(S1));
  });

  it("[select.highlight#removed-unit] the selection store drops a unit removed from the game", () => {
    const game = createGameStore(threeStands);
    const selection = createSelectionStore(units(unitA ?? "", unitB ?? ""));
    followGame(selection, game);

    game.dispatch({ type: "units.remove", args: { unitIds: [unitA ?? ""] } });

    expect(selection.getSelection()).toEqual(units(unitB ?? ""));
  });

  it("[select.highlight#removed] the selection store drops a stand removed from the game", () => {
    const game = createGameStore(regimentOfSeven());
    const selection = createSelectionStore(stands(S1, S2));
    followGame(selection, game);

    game.dispatch({ type: "stands.remove", args: { standIds: [S2] } });

    expect(selection.getSelection()).toEqual(stands(S1));
  });

  it("[select.highlight#removed] keeps the same selection when everything remains", () => {
    const selection = stands("A", "B");
    const pruned = { type: "pruned", unitIds: [], standIds: ["A", "B"], looseIds: [] } as const;
    expect(reduceSelection(selection, pruned)).toBe(selection);
  });

  it("selects only an added unit", () => {
    expect(reduceSelection(stands("A"), { type: "added", unitId: "U" })).toEqual(units("U"));
  });

  it("[select.menu#items] select all replaces a stand selection with every unit in game order", () => {
    const unitIds = threeStands.units.map(({ id }) => id);
    const all = { type: "all", unitIds } as const;
    expect(steps(stands("A"), all, { type: "cleared" })).toEqual([
      units(unitA ?? "", unitB ?? "", unitC ?? ""),
      NOTHING_SELECTED,
    ]);
  });
});

describe("selected stands", () => {
  const regiment = regimentOfSeven();

  it("[select.highlight#unit] a selected unit covers all its stands", () => {
    const selection = units(REGIMENT_UNIT_ID);
    expect(selectedStandIds(selection, regiment)).toEqual(REGIMENT_STAND_IDS);
    expect(REGIMENT_STAND_IDS.every((id) => isStandSelected(selection, regiment, id))).toBe(true);
  });

  it("[select.highlight#unit] a selected stand covers only itself", () => {
    const selection = stands(S5);
    expect(selectedStandIds(selection, regiment)).toEqual([S5]);
    expect(REGIMENT_STAND_IDS.filter((id) => isStandSelected(selection, regiment, id))).toEqual([
      S5,
    ]);
  });
});

describe("loose token selection", () => {
  const game = tableWith(standAt("A", SQUARE_25, 0));
  const unitA = unitOf(game, "A");
  const loose = (...ids: string[]): Selection => ({ kind: "loose", ids });
  const on = (looseId: string, keys: Keys = {}): SelectionEvent => ({
    type: "click",
    hit: { looseId },
    shift: keys.shift ?? false,
    alt: keys.alt ?? false,
  });

  it("[loose.select#click] clicks and Shift+clicks build a token selection that a stand replaces", () => {
    const seen = steps(
      units(unitA),
      on("O"),
      on("X", { shift: true }),
      on("O", { shift: true }),
      click(game, "A"),
      on("O", { shift: true }),
    );

    expect(seen).toEqual([loose("O"), loose("O", "X"), loose("X"), units(unitA), loose("O")]);
  });

  it("[loose.select#click] Alt makes no difference to a click on a token", () => {
    expect(reduceSelection(stands("A"), on("O", { alt: true }))).toEqual(loose("O"));
  });

  it("[loose.select#click] grabbing an unselected token selects it alone, a selected one keeps the selection", () => {
    const selected = loose("O", "X");
    const grab = (looseId: string, shift = false): SelectionEvent => ({
      type: "grabbed",
      hit: { looseId },
      shift,
      alt: false,
    });

    expect(reduceSelection(selected, grab("X"))).toBe(selected);
    expect(reduceSelection(units(unitA), grab("X"))).toEqual(loose("X"));
    expect(reduceSelection(loose("O"), grab("X", true))).toEqual(loose("O", "X"));
  });

  it("[loose.select#box-and-all] a Shift box catching no stand clears a token selection", () => {
    const boxed: SelectionEvent = { type: "boxed", hits: [], shift: true, alt: false };

    expect(reduceSelection(loose("O", "X"), boxed)).toEqual(units());
  });

  it("[loose.select#box-and-all] a box catching a stand replaces a token selection, Shift or not", () => {
    const hits = [{ standId: "A", unitId: unitA }];
    for (const shift of [false, true]) {
      const boxed: SelectionEvent = { type: "boxed", hits, shift, alt: false };
      expect(reduceSelection(loose("O"), boxed)).toEqual(units(unitA));
    }
  });

  it("[loose.select#box-and-all] Select all replaces a token selection with every unit", () => {
    expect(reduceSelection(loose("O"), { type: "all", unitIds: [unitA] })).toEqual(units(unitA));
  });

  it("[loose.select#click] Escape and an empty-table click clear a token selection", () => {
    expect(reduceSelection(loose("O"), { type: "escape" }).ids).toEqual([]);
    expect(reduceSelection(loose("O"), click(game, null)).ids).toEqual([]);
  });

  it("[loose.select#click] prunes tokens the game no longer has", () => {
    const pruned = { type: "pruned", unitIds: [unitA], standIds: ["A"], looseIds: ["X"] } as const;

    expect(reduceSelection(loose("O", "X"), pruned)).toEqual(loose("X"));
  });

  it("[loose.highlight#outline] a token selection covers no stand and turns nothing", () => {
    const selection = loose("O");

    expect(selectedStandIds(selection, game)).toEqual([]);
    expect(isStandSelected(selection, game, "A")).toBe(false);
    expect(turnTarget(selection, game)).toEqual({ kind: "none" });
    expect(isLooseSelected(selection, "O")).toBe(true);
    expect(isLooseSelected(selection, "X")).toBe(false);
    expect(isLooseSelected(units("O"), "O")).toBe(false);
  });
});
