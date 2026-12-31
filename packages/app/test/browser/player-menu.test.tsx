import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith, unitId } from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { menuItem, openToolbarMenu, toolbarItemEnabled } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const U = unitId(0);
const V = unitId(1);

/** Units `U` and `V` of "Player 1"; `V` is "Player 2"'s when `split`. */
function twoUnits(split = false): GameState {
  const game = tableWith(standAt("A", SQUARE_25, 0), standAt("B", SQUARE_25, -200));
  return {
    ...game,
    units: game.units.map((unit) => (split && unit.id === V ? withPlayer(unit, 2) : unit)),
  };
}

function selected(): Selection | undefined {
  return window.__wargaming?.getSelection();
}

describe('the "Player" submenu', () => {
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
    await render(<App store={store} selection={selection} />);
    await mountedCamera();
  }

  afterEach(() => unsubscribe());

  /** The marked players' names, read with the submenu open; closes the menus after. */
  async function marked(): Promise<string[]> {
    const submenu = await openToolbarMenu(page, "Edit", "Player");
    const names = [...submenu.element().querySelectorAll('[role="menuitemradio"]')]
      .filter((item) => item.getAttribute("aria-checked") === "true")
      .map((item) => item.textContent?.trim() ?? "");
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
    return names;
  }

  async function choose(name: string) {
    const submenu = await openToolbarMenu(page, "Edit", "Player");
    await userEvent.click(menuItem(submenu, name));
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  }

  it("[player.menu#give] hands both units to Player 2 with one command, keeps them selected and marks Player 2, until an undo; units of both players mark neither", async () => {
    await show(twoUnits(), { kind: "units", ids: [U, V] });

    expect(await marked()).toEqual(["Player 1"]);
    await choose("Player 2");

    expect(applied).toEqual([{ type: "units.set-player", args: { unitIds: [U, V], player: 2 } }]);
    expect(selected()).toEqual({ kind: "units", ids: [U, V] });
    expect(await marked()).toEqual(["Player 2"]);

    await choose("Player 2");
    expect(applied).toHaveLength(1);

    store.undo();
    expect(await marked()).toEqual(["Player 1"]);

    store.dispatch({ type: "units.set-player", args: { unitIds: [V], player: 2 } });
    expect(await marked()).toEqual([]);
  });

  it("[player.menu#disabled] Player is disabled with nothing selected, with a stand selected with Alt, and with the Ruler on", async () => {
    const game = createNewGame();
    const [unit] = game.units;
    const hit = { standId: unit?.standIds[0] ?? "", unitId: unit?.id ?? "" };
    await show(game);
    const playerEnabled = () => toolbarItemEnabled(page, "Edit", "Player");

    expect(await playerEnabled()).toBe(false);

    selection.dispatch({ type: "click", hit, shift: false, alt: true });
    expect(selected()).toEqual({ kind: "stands", ids: [hit.standId] });
    expect(await playerEnabled()).toBe(false);

    selection.dispatch({ type: "click", hit, shift: false, alt: false });
    expect(await playerEnabled()).toBe(true);
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Ruler" }));
    expect(await playerEnabled()).toBe(false);
  });
});
