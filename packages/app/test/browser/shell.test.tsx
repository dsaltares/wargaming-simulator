import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { renderApp, resetTheme } from "./theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  menuLabels,
  menuOutline,
  openToolbarMenu,
} from "./toolbar.ts";

const EDIT_ITEMS = [
  "Cut",
  "Copy",
  "Paste",
  "Select all",
  "Deselect all",
  "Group",
  "Edit unit",
  "Player",
  "Edit terrain",
  "Delete",
] as const;

/** A new game; `selectTheUnit` selects its one unit. */
async function show() {
  await resetTheme();
  const store = createAppStore(createNewGame());
  const selection = createSelectionStore();
  await render(<App store={store} selection={selection} />);
  return {
    selectTheUnit: () =>
      selection.dispatch({ type: "all", unitIds: store.getState().units.map(({ id }) => id) }),
  };
}

describe("app shell", () => {
  it("[shell.toolbar#layout] the toolbar spans the top and the 3D view fills the rest", async () => {
    await resetTheme();
    await renderApp();

    expect(window.innerWidth).toBe(1280);
    expect(window.innerHeight).toBe(800);
    await expect.poll(() => document.title).toBe("Wargaming Simulator");

    const toolbar = page.getByRole("toolbar");
    await expect.element(toolbar.getByRole("button", { name: "Reset view" })).toBeVisible();
    await expect.element(toolbar.getByRole("button", { name: "Game" })).toBeVisible();

    const bar = toolbar.element().getBoundingClientRect();
    expect({ top: bar.top, left: bar.left, width: bar.width }).toEqual({
      top: 0,
      left: 0,
      width: 1280,
    });

    const view = page.getByRole("main", { name: "3D view" }).element().getBoundingClientRect();
    expect({ top: view.top, left: view.left, width: view.width, bottom: view.bottom }).toEqual({
      top: bar.bottom,
      left: 0,
      width: 1280,
      bottom: 800,
    });
  });

  it("[shell.toolbar#stand-controls] Add and Edit sit left of Reset view and hold the stand controls", async () => {
    await resetTheme();
    await renderApp();

    const toolbar = page.getByRole("toolbar");
    const right = (name: string) =>
      toolbar.getByRole("button", { name, exact: true }).element().getBoundingClientRect().right;
    const resetLeft = toolbar
      .getByRole("button", { name: "Reset view" })
      .element()
      .getBoundingClientRect().left;
    expect(right("Add")).toBeLessThan(resetLeft);
    expect(right("Edit")).toBeLessThan(resetLeft);

    expect(menuLabels(await openToolbarMenu(page, "Add"))).toContain("Add unit");
    await userEvent.keyboard("{Escape}");
    expect(menuLabels(await openToolbarMenu(page, "Edit"))).toEqual(
      expect.arrayContaining(["Group", "Edit unit", "Delete"]),
    );
  });

  it("[shell.toolbar#measure-controls] the toolbar's buttons read left to right, Reset view at the right edge", async () => {
    await resetTheme();
    await renderApp();

    const buttons = page.getByRole("toolbar").getByRole("button").elements();
    const names = buttons
      .map((button) => ({
        name: button.getAttribute("aria-label"),
        left: button.getBoundingClientRect().left,
      }))
      .sort((a, b) => a.left - b.left)
      .map(({ name }) => name);

    expect(names).toEqual([
      "Game",
      "Undo",
      "Redo",
      "Add",
      "Edit",
      "Ruler",
      "Range",
      "Terrain",
      "Dice",
      "Tokens",
      "Snap",
      "Reset view",
    ]);
    const reset = page
      .getByRole("toolbar")
      .getByRole("button", { name: "Reset view" })
      .element()
      .getBoundingClientRect();
    expect(window.innerWidth - reset.right).toBeLessThanOrEqual(8);
  });
});

describe("the toolbar menus", () => {
  it("[shell.toolbar-menus#game] Game holds New game, Save game, Load game…, Players…, the Table, Units and Theme submenus, then Home", async () => {
    await resetTheme();
    await renderApp();

    const menu = await openToolbarMenu(page, "Game");

    expect(menuLabels(menu)).toEqual([
      "New game",
      "Save game",
      "Load game…",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Home",
    ]);
    for (const submenu of ["Table", "Units", "Theme"]) {
      expect(menuItem(menu, submenu).getAttribute("aria-haspopup")).toBe("menu");
    }
  });

  it("[shell.toolbar-menus#add] Add holds Add unit, then Add terrain, in measure mode too", async () => {
    await resetTheme();
    await renderApp();
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Ruler" }));

    const menu = await openToolbarMenu(page, "Add");

    expect(menuLabels(menu)).toEqual(["Add unit", "Add terrain"]);
  });

  it("[shell.toolbar-menus#edit] Edit reads the Clipboard, Select, Unit and Terrain sections, then Delete; Edit unit opens its submenu", async () => {
    const { selectTheUnit } = await show();
    const menu = await openToolbarMenu(page, "Edit");

    expect(menuOutline(menu)).toEqual([
      { heading: "Clipboard" },
      { item: "Cut" },
      { item: "Copy" },
      { item: "Paste" },
      { heading: "Select" },
      { item: "Select all" },
      { item: "Deselect all" },
      { heading: "Unit" },
      { item: "Group" },
      { item: "Edit unit" },
      { item: "Player" },
      { heading: "Terrain" },
      { item: "Edit terrain" },
      { item: "Delete" },
    ]);

    await userEvent.keyboard("{Escape}");
    selectTheUnit();
    const submenu = await openToolbarMenu(page, "Edit", "Edit unit");
    expect(menuLabels(submenu)).toEqual([
      "Rename…",
      "Reform…",
      "Remove a casualty",
      "Remove casualties…",
      "Ungroup",
    ]);
  });
});

describe("toolbar names and rules", () => {
  it("[shell.toolbar-names#disabled] with nothing selected only Select all is enabled; with the unit, Cut, Copy, Edit unit, Player and Delete too", async () => {
    const { selectTheUnit } = await show();
    const enabled = (menu: Awaited<ReturnType<typeof openToolbarMenu>>) =>
      EDIT_ITEMS.filter((item) => !isDisabled(menuItem(menu, item)));

    expect(enabled(await openToolbarMenu(page, "Edit"))).toEqual(["Select all"]);
    await userEvent.keyboard("{Escape}");

    selectTheUnit();
    expect(enabled(await openToolbarMenu(page, "Edit"))).toEqual([
      "Cut",
      "Copy",
      "Select all",
      "Deselect all",
      "Edit unit",
      "Player",
      "Delete",
    ]);
  });

  it("[shell.toolbar-names#dialog] choosing Add unit closes the menu and opens its dialog reading Unit 2", async () => {
    await resetTheme();
    await renderApp();

    await chooseToolbarItem(page, "Add", "Add unit");

    const dialog = page.getByRole("dialog", { name: "Add unit" });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByLabelText("Name")).toHaveValue("Unit 2");
    expect(page.getByRole("menu").elements()).toEqual([]);
  });
});
