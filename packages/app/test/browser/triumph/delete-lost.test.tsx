import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWith, unitOf } from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const BASE = { shape: "rect", width: 40, depth: 15 } as const;
const SPEAR = "Uspear000000000000000";
const CAMP = "Ucamp0000000000000000";
const KNIGHTS = "Uknights0000000000000";
const CAMP_STAND = "Scamp0000000000000000";
const GARRISON = "Sgarrison00000000000";
const ALL = [SPEAR, CAMP, KNIGHTS];

/**
 * A Triumph! game whose battle is `done`: "Player 1" has the units "Spear" and "Camp", the camp
 * garrisoned, and "Player 2" the unit "Knights".
 */
function battleDone(): GameState {
  const spear: Stand = {
    ...standAt("Sspear000000000000000", BASE, 0, 300),
    troop: { type: "spear" },
  };
  const camp: Stand = {
    ...standAt(CAMP_STAND, { shape: "rect", width: 80, depth: 40 }, 300, 300),
    camp: "camp",
  };
  const knights: Stand = {
    ...standAt("Sknights0000000000000", BASE, 0, -300),
    troop: { type: "knights" },
  };
  return {
    ...tableWith(),
    stands: [spear, camp, knights],
    units: [
      unitOf(SPEAR, [spear.id], undefined, "Spear"),
      { ...unitOf(CAMP, [camp.id], undefined, "Camp"), tokens: [{ kind: "garrisoned", count: 1 }] },
      { ...unitOf(KNIGHTS, [knights.id], undefined, "Knights"), player: 2 },
    ],
    players: [
      { seat: 1, name: "Player 1", colour: "red" },
      { seat: 2, name: "Player 2", colour: "blue" },
    ],
    battle: { advantage: "b", flankMarches: [], lateCamps: [], step: "done" },
    armies: [
      {
        seat: 1,
        offTable: [{ id: GARRISON, place: "garrison", camp: CAMP_STAND, troop: { type: "horde" } }],
      },
    ],
    game: "triumph",
  };
}

const LOST = { type: "army.take-off", args: { unitIds: ALL, place: "lost" } };

describe("Delete after the deployment", () => {
  let store: AppStore;
  let selection: SelectionStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, initial: Selection) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore(initial);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} selection={selection} platform="Windows" />);
    await mountedCamera();
  }

  afterEach(() => unsubscribe());

  function lostOf(seat: 1 | 2): string[] {
    const army = store.getState().armies?.find((found) => found.seat === seat);
    return army?.offTable.filter(({ place }) => place === "lost").map(({ id }) => id) ?? [];
  }

  it("[army.delete-lost#both] the Delete button takes the three units off as lost; one undo brings all back", async () => {
    const game = battleDone();
    await show(game, { kind: "units", ids: ALL });

    await chooseToolbarItem(page, "Edit", "Delete");
    await expect.poll(() => store.getState().units).toEqual([]);

    expect(applied).toEqual([LOST]);
    expect(selection.getSelection().ids).toEqual([]);
    expect(lostOf(1)).toEqual([GARRISON, "Sspear000000000000000"]);
    expect(store.getState().armies?.[0]?.lostCamps).toEqual([{ id: CAMP_STAND, camp: "camp" }]);
    expect(lostOf(2)).toEqual(["Sknights0000000000000"]);

    store.undo();
    expect(store.getState()).toEqual(game);
  });

  it("[army.delete-lost#both] Delete and Backspace apply the same take-off as the button", async () => {
    await show(battleDone(), { kind: "units", ids: ALL });
    await userEvent.keyboard("{Delete}");
    await expect.poll(() => applied).toEqual([LOST]);
    store.undo();

    selection.dispatch({ type: "all", unitIds: ALL });
    await userEvent.keyboard("{Backspace}");
    await expect.poll(() => applied).toEqual([LOST, LOST]);
  });

  it("[army.delete-lost#cut] Cut applies units.remove and the state has no armies", async () => {
    const { armies: _, ...game } = battleDone();
    await show(
      { ...game, units: game.units.map(({ tokens: __, ...unit }) => unit) },
      { kind: "units", ids: [SPEAR] },
    );

    await chooseToolbarItem(page, "Edit", "Cut");
    await expect.poll(() => applied.map(({ type }) => type)).toEqual(["units.remove"]);
    expect(store.getState().armies).toBeUndefined();
  });
});
