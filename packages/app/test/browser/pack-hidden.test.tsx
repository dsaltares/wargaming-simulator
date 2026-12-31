import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { isDisabled, menuItem, menuLabels, menuOutline, openToolbarMenu } from "./toolbar.ts";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";

/** A Triumph! game with one unit whose 40 × 15 mm stand is at (0, 0). */
function triumphGame(): GameState {
  return {
    ...tableWith(standAt(A, { shape: "rect", width: 40, depth: 15 }, 0)),
    game: "triumph",
  };
}

const unitId = (game: GameState) => game.units[0]?.id ?? "";

function selected(): Selection | undefined {
  return window.__wargaming?.getSelection();
}

describe("what a Triumph! game hides", () => {
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, selection: Selection = { kind: "units", ids: [] }) {
    await resetTheme();
    const store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(
      <App store={store} selection={createSelectionStore(selection)} platform="Windows" />,
    );
    view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${A}`)).toBeTruthy();
  }

  afterEach(async () => {
    unsubscribe();
    await userEvent.keyboard("{/Alt}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  const over = (point: TablePoint) => pixelOf(view, point);

  it("[pack.hidden#game-menu] the Game menu has Players… and Armies…, no Units submenu, and Home last", async () => {
    await show(triumphGame());

    const menu = await openToolbarMenu(page, "Game");
    expect(menuLabels(menu)).toEqual([
      "New game",
      "Save game",
      "Load game…",
      "Players…",
      "Armies…",
      "Table",
      "Theme",
      "Home",
    ]);
    await userEvent.keyboard("{Escape}");
  });

  it("[pack.hidden#edit-menu] the Edit menu has no Group, Player and Take off the table follow Edit unit, which holds Rename… and General", async () => {
    const game = triumphGame();
    await show(game, { kind: "units", ids: [unitId(game)] });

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
      { item: "Edit unit" },
      { item: "Player" },
      { item: "Take off the table" },
      { heading: "Terrain" },
      { item: "Edit terrain" },
      { item: "Delete" },
    ]);
    expect(isDisabled(menuItem(menu, "Edit unit"))).toBe(false);

    await userEvent.keyboard("{Escape}");
    const submenu = await openToolbarMenu(page, "Edit", "Edit unit");
    expect(menuLabels(submenu)).toEqual(["Rename…", "General"]);
  });

  it("[pack.hidden#x-key] X applies nothing, then Delete removes the unit", async () => {
    const game = triumphGame();
    await show(game, { kind: "units", ids: [unitId(game)] });

    await userEvent.keyboard("{KeyX}");
    expect(applied).toEqual([]);

    await userEvent.keyboard("{Delete}");
    expect(applied.map(({ type }) => type)).toEqual(["units.remove"]);
  });

  it("[pack.alt#click-drag] Alt+click and Alt+drag select and move the unit", async () => {
    const game = triumphGame();
    await show(game);
    const unit: Selection = { kind: "units", ids: [unitId(game)] };
    const target = canvasElement();

    await userEvent.keyboard("{Alt>}");
    await userEvent.pointer({ target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft]" });
    expect(selected()).toEqual(unit);

    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 0, y: 100 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await userEvent.keyboard("{/Alt}");

    expect(selected()).toEqual(unit);
    expect(applied.map(({ type }) => type)).toEqual(["units.move"]);
  });

  it("[pack.alt#box] an Alt box selects the unit", async () => {
    const game = triumphGame();
    await show(game);
    const target = canvasElement();

    await userEvent.keyboard("{Alt>}");
    await userEvent.pointer([
      { target, coords: over({ x: -100, y: 100 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 100, y: -100 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await userEvent.keyboard("{/Alt}");

    expect(selected()).toEqual({ kind: "units", ids: [unitId(game)] });
  });
});
