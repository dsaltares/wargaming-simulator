import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, menuItem, openToolbarMenu } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const [S1, S2, S3, S4, S5, S6, S7] = REGIMENT_STAND_IDS;
const RANGE_ERROR = "Enter a whole number from 1 to 7.";

describe("removing casualties", () => {
  let store: AppStore;
  let selection: SelectionStore;

  async function show(game: GameState, selected: string[]): Promise<Command[]> {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore({ kind: "units", ids: selected });
    await render(<App store={store} selection={selection} />);
    await mountedCamera();
    const applied: Command[] = [];
    store.onApplied((command) => applied.push(command));
    return applied;
  }

  function positionsOf(ids: readonly (string | undefined)[]) {
    return ids.map((id) => store.getState().stands.find((stand) => stand.id === id)?.position);
  }

  const regimentSelected = () => ({ kind: "units", ids: [REGIMENT_UNIT_ID] });
  const nothingSelected = () => ({ kind: "units", ids: [] });
  const dialog = () => page.getByRole("dialog", { name: "Remove casualties" });

  async function openCasualties() {
    await chooseToolbarItem(page, "Edit", "Edit unit", "Remove casualties…");
    await expect.element(dialog()).toBeVisible();
    return dialog();
  }

  it("[unit.casualty#menu] Remove a casualty removes S7 with one stands.remove, the regiment still selected", async () => {
    const applied = await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const front = positionsOf([S1, S2, S3, S4, S5, S6]);

    const submenu = await openToolbarMenu(page, "Edit", "Edit unit");
    const item = menuItem(submenu, "Remove a casualty");
    expect(item.querySelector("[data-slot=dropdown-menu-shortcut]")?.textContent).toBe("X");
    await userEvent.click(item);

    expect(applied).toEqual([{ type: "stands.remove", args: { standIds: [S7] } }]);
    expect(positionsOf([S1, S2, S3, S4, S5, S6])).toEqual(front);
    expect(window.__wargaming?.getSelection()).toEqual(regimentSelected());
  });

  it("[unit.casualty#key] X then removes S6", async () => {
    const applied = await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    await chooseToolbarItem(page, "Edit", "Edit unit", "Remove a casualty");
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();

    await userEvent.keyboard("{KeyX}");

    expect(applied).toEqual([
      { type: "stands.remove", args: { standIds: [S7] } },
      { type: "stands.remove", args: { standIds: [S6] } },
    ]);
    expect(window.__wargaming?.getSelection()).toEqual(regimentSelected());
  });

  it("[unit.casualty#last] X on a new game's one-stand unit leaves no units and nothing selected", async () => {
    const game = createNewGame();
    const unit = game.units[0];
    const applied = await show(game, [unit?.id ?? ""]);

    await userEvent.keyboard("{KeyX}");

    expect(applied).toEqual([{ type: "stands.remove", args: { standIds: unit?.standIds } }]);
    expect(store.getState().units).toEqual([]);
    await expect.poll(() => window.__wargaming?.getSelection()).toEqual(nothingSelected());
  });

  it("[unit.casualty#ignored] X with two units selected, in measure mode, or with Cmd or Ctrl held, applies nothing", async () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200));
    const [first, second] = game.units.map(({ id }) => id);
    const applied = await show(game, [first ?? "", second ?? ""]);

    await userEvent.keyboard("{KeyX}");
    selection.dispatch({
      type: "click",
      hit: { standId: A, unitId: first ?? "" },
      shift: false,
      alt: false,
    });
    await userEvent.click(page.getByRole("button", { name: "Ruler" }));
    await userEvent.keyboard("{KeyX}");
    await userEvent.click(page.getByRole("button", { name: "Ruler" }));
    await userEvent.keyboard("{Meta>}{KeyX}{/Meta}");
    await userEvent.keyboard("{Control>}{KeyX}{/Control}");

    expect(applied).toEqual([]);
    expect(store.getState().units).toHaveLength(2);
  });

  it("[unit.casualties-dialog#two] Remove casualties with 2 removes S6 and S7 in one stands.remove", async () => {
    const applied = await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const front = positionsOf([S1, S2, S3, S4, S5]);

    const open = await openCasualties();
    await expect.element(open.getByLabelText("Casualties")).toHaveValue("1");
    await userEvent.fill(open.getByLabelText("Casualties"), "2");
    await userEvent.click(open.getByRole("button", { name: "Remove" }));

    await expect.element(open).not.toBeInTheDocument();
    expect(applied).toEqual([{ type: "stands.remove", args: { standIds: [S6, S7] } }]);
    expect(positionsOf([S1, S2, S3, S4, S5])).toEqual(front);
    expect(window.__wargaming?.getSelection()).toEqual(regimentSelected());
  });

  it("[unit.casualties-dialog#range] 0, 8 and 1.5 show the range and disable Remove", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const open = await openCasualties();

    for (const text of ["0", "8", "1.5"]) {
      await userEvent.fill(open.getByLabelText("Casualties"), text);
      await expect.element(open.getByText(RANGE_ERROR)).toBeVisible();
      await expect.element(open.getByRole("button", { name: "Remove" })).toBeDisabled();
    }
  });

  it("[unit.casualties-dialog#all] 7 casualties remove every stand and the unit", async () => {
    const applied = await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);

    const open = await openCasualties();
    await userEvent.fill(open.getByLabelText("Casualties"), "7");
    await userEvent.click(open.getByRole("button", { name: "Remove" }));

    expect(applied).toEqual([
      { type: "stands.remove", args: { standIds: [S1, S2, S3, S4, S5, S6, S7] } },
    ]);
    expect(store.getState().units).toEqual([]);
    await expect.poll(() => window.__wargaming?.getSelection()).toEqual(nothingSelected());
  });

  it("[unit.casualties-dialog#cancel] Cancel and Escape close the dialog and apply nothing", async () => {
    const applied = await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);

    const open = await openCasualties();
    await userEvent.click(open.getByRole("button", { name: "Cancel" }));
    await expect.element(open).not.toBeInTheDocument();

    await openCasualties();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(applied).toEqual([]);
    expect(store.getState().units[0]?.standIds).toHaveLength(7);
  });
});
