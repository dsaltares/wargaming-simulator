import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWith, unitId, unitOf } from "@wargaming/core/test/fixtures.ts";
import { reserveOf } from "@wargaming/core/triumph/army.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  isDisabled,
  menuItem,
  menuLabels,
  openToolbarMenu,
  toolbarItemEnabled,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const BASE = { shape: "rect", width: 40, depth: 15 } as const;
const SPEAR = "Uspear000000000000000";
const KNIGHTS = "Uknights0000000000000";
const CAMP = "Ucamp0000000000000000";

function stand(id: string, x: number, extra: Partial<Stand>): Stand {
  return { ...standAt(id, BASE, x, 300), ...extra };
}

/** A Triumph! game without armies: "Player 1" has the units "Spear" and "Knights", and a camp. */
function triumphGame(): GameState {
  const stands: Stand[] = [
    stand("Sspear000000000000000", 0, { troop: { type: "spear" } }),
    stand("Sknights0000000000000", 100, { troop: { type: "knights" } }),
    {
      ...standAt("Scamp0000000000000000", { shape: "rect", width: 80, depth: 40 }, 300, 300),
      camp: "camp",
    },
  ];
  return {
    ...tableWith(),
    stands,
    units: [
      {
        ...unitOf(SPEAR, [stands[0]?.id ?? ""], undefined, "Spear"),
        tokens: [{ kind: "pinned", count: 1 }],
      },
      unitOf(KNIGHTS, [stands[1]?.id ?? ""], undefined, "Knights"),
      unitOf(CAMP, [stands[2]?.id ?? ""], undefined, "Camp"),
    ],
    game: "triumph",
  };
}

function selected(): Selection | undefined {
  return window.__wargaming?.getSelection();
}

describe('"Take off the table" in the "Edit" menu', () => {
  let store: AppStore;
  let selection: SelectionStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, initial: Selection = { kind: "units", ids: [] }) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore(initial);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} selection={selection} platform="Windows" />);
    await mountedCamera();
  }

  afterEach(() => unsubscribe());

  const takeOffEnabled = () => toolbarItemEnabled(page, "Edit", "Take off the table");

  it("[army.menu#take-off] Back to reserve takes both units off with one command and empties the selection", async () => {
    const game = triumphGame();
    await show(game, { kind: "units", ids: [SPEAR, KNIGHTS] });

    const submenu = await openToolbarMenu(page, "Edit", "Take off the table");
    expect(menuLabels(submenu)).toEqual(["Lost", "Back to reserve", "Set aside"]);
    await userEvent.click(menuItem(submenu, "Back to reserve"));
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();

    expect(applied).toEqual([
      { type: "army.take-off", args: { unitIds: [SPEAR, KNIGHTS], place: "reserve" } },
    ]);
    expect(selected()?.ids).toEqual([]);
    expect(reserveOf(store.getState(), 1).map(({ id }) => id)).toEqual([
      "Sspear000000000000000",
      "Sknights0000000000000",
    ]);
  });

  it("[army.menu#take-off] with the camp selected only Lost is enabled; the keyboard skips the others", async () => {
    await show(triumphGame(), { kind: "units", ids: [CAMP] });

    const submenu = await openToolbarMenu(page, "Edit", "Take off the table");
    expect(menuLabels(submenu)).toEqual(["Lost", "Back to reserve", "Set aside"]);
    expect(isDisabled(menuItem(submenu, "Lost"))).toBe(false);
    expect(menuItem(submenu, "Back to reserve").getAttribute("aria-disabled")).toBe("true");
    expect(menuItem(submenu, "Set aside").getAttribute("aria-disabled")).toBe("true");

    await expect.poll(() => document.activeElement).toBe(menuItem(submenu, "Lost"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(menuItem(submenu, "Lost"));
    await userEvent.keyboard("{Escape}");
  });

  it("[army.menu#take-off] undo brings the units back with their names and tokens", async () => {
    const game = triumphGame();
    await show(game, { kind: "units", ids: [SPEAR, KNIGHTS] });

    const submenu = await openToolbarMenu(page, "Edit", "Take off the table");
    await userEvent.click(menuItem(submenu, "Set aside"));
    await expect.poll(() => store.getState().units).toHaveLength(1);
    store.undo();

    expect(store.getState().units).toEqual(game.units);
    expect(store.getState().armies).toBeUndefined();
  });

  it("[army.menu#take-off] disabled with nothing selected and in measure mode, enabled with a camp among the units", async () => {
    await show(triumphGame());

    expect(await takeOffEnabled()).toBe(false);
    selection.dispatch({ type: "all", unitIds: [SPEAR, CAMP] });
    expect(await takeOffEnabled()).toBe(true);
    selection.dispatch({ type: "all", unitIds: [SPEAR] });
    expect(await takeOffEnabled()).toBe(true);
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Ruler" }));
    expect(await takeOffEnabled()).toBe(false);
  });

  it("[army.menu#lost] without a battle, Lost takes the Spear and the camp off as lost with one command", async () => {
    const game = triumphGame();
    await show(
      {
        ...game,
        stands: game.stands.filter(({ id }) => id !== "Sknights0000000000000"),
        units: game.units.filter(({ id }) => id !== KNIGHTS),
      },
      { kind: "units", ids: [SPEAR, CAMP] },
    );

    const submenu = await openToolbarMenu(page, "Edit", "Take off the table");
    await userEvent.click(menuItem(submenu, "Lost"));
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();

    expect(applied).toEqual([
      { type: "army.take-off", args: { unitIds: [SPEAR, CAMP], place: "lost" } },
    ]);
    expect(selected()?.ids).toEqual([]);
    const army = store.getState().armies?.[0];
    expect(army?.offTable.map(({ place }) => place)).toEqual(["lost"]);
    expect(army?.lostCamps).toEqual([{ id: "Scamp0000000000000000", camp: "camp" }]);
  });

  it("[army.menu#take-off] a Generic game has no Take off the table", async () => {
    const generic = tableWith(standAt("A", BASE, 0));
    await show(generic, { kind: "units", ids: [unitId(0)] });

    const menu = await openToolbarMenu(page, "Edit");
    expect(menuLabels(menu)).not.toContain("Take off the table");
    await userEvent.keyboard("{Escape}");
  });
});
