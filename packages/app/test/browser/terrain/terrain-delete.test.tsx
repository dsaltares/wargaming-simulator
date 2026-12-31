import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "#test/browser/measure-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  openToolbarMenu,
  toolbarItemEnabled,
} from "#test/browser/toolbar.ts";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "HouSEAq8_Pw3rTz-k7Ld5";
const B = "HouSEBq8_Pw3rTz-k7Ld5";
const C = "HouSECq8_Pw3rTz-k7Ld5";
const AT: Record<string, TablePoint> = {
  [A]: { x: -300, y: 0 },
  [B]: { x: 0, y: 0 },
  [C]: { x: 300, y: 0 },
};

function house(id: string): TerrainPiece {
  return {
    id,
    kind: "house",
    position: AT[id],
    facing: 0,
    size: { type: "model" },
  } as TerrainPiece;
}

function withHouses(state: GameState, ...ids: string[]): GameState {
  return { ...state, terrain: ids.map(house) };
}

function toolbarButton(name: string) {
  return page.getByRole("toolbar").getByRole("button", { name, exact: true });
}

const pieceIds = (store: AppStore) => store.getState().terrain.map(({ id }) => id);

describe("deleting and selecting all terrain pieces", () => {
  let store: AppStore;
  let view: Camera;
  let applied: unknown[];

  async function show(game: GameState, platform?: string) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} platform={platform} />);
    view = await mountedCamera();
    for (const { id } of game.terrain) {
      await expect.poll(() => getScene()?.getObjectByName(`terrain-pick:${id}`)).toBeTruthy();
    }
    applied = [];
    store.onApplied((command) => applied.push(command));
    await userEvent.click(toolbarButton("Terrain"));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);
  }

  async function select(...ids: string[]) {
    for (const [index, id] of ids.entries()) {
      const shift = index > 0;
      if (shift) {
        await userEvent.keyboard("{Shift>}");
      }
      await userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, AT[id] ?? { x: 0, y: 0 }),
        keys: "[MouseLeft]",
      });
      if (shift) {
        await userEvent.keyboard("{/Shift}");
      }
    }
    await frames(1);
    expect(bridge().getTerrainSelection()).toEqual(ids);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[terrain-delete.selected#two] Delete applies one terrain.remove naming A and C, leaving B", async () => {
    await show(withHouses(tableWith(), A, B, C));
    await select(A, C);

    await userEvent.keyboard("{Delete}");

    expect(applied).toEqual([{ type: "terrain.remove", args: { terrainIds: [A, C] } }]);
    expect(pieceIds(store)).toEqual([B]);
    expect(bridge().getTerrainSelection()).toEqual([]);
  });

  it("[terrain-delete.selected#two] the Delete button and Backspace delete the selected pieces too", async () => {
    await show(withHouses(tableWith(), A, B, C));
    await select(A, C);

    await chooseToolbarItem(page, "Edit", "Delete");
    await select(B);
    await userEvent.keyboard("{Backspace}");

    expect(applied).toEqual([
      { type: "terrain.remove", args: { terrainIds: [A, C] } },
      { type: "terrain.remove", args: { terrainIds: [B] } },
    ]);
    expect(pieceIds(store)).toEqual([]);
  });

  it("[terrain-delete.selected#two] with no piece selected the button is disabled and Delete does nothing", async () => {
    await show(withHouses(createNewGame(), A));

    await userEvent.keyboard("{Delete}");

    expect(await toolbarItemEnabled(page, "Edit", "Delete")).toBe(false);
    expect(applied).toEqual([]);
    expect(pieceIds(store)).toEqual([A]);
  });

  it("[terrain-delete.selected#two] Delete does nothing while the Edit menu is open", async () => {
    await show(withHouses(tableWith(), A));
    await select(A);
    await openToolbarMenu(page, "Edit");

    await userEvent.keyboard("{Delete}");

    expect(applied).toEqual([]);
    expect(bridge().getTerrainSelection()).toEqual([A]);
  });

  it("[terrain-select.all#all] Ctrl+A selects A and B and no unit", async () => {
    await show(withHouses(createNewGame(), A, B), "Windows");

    await userEvent.keyboard("{Control>}a{/Control}");

    expect(bridge().getTerrainSelection()).toEqual([A, B]);
    expect(bridge().getSelection().ids).toEqual([]);
    expect(applied).toEqual([]);
  });

  it("[terrain-select.all#all] Cmd+A on macOS selects every piece", async () => {
    await show(withHouses(createNewGame(), A, B), "macOS");

    await userEvent.keyboard("{Meta>}a{/Meta}");

    expect(bridge().getTerrainSelection()).toEqual([A, B]);
    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[terrain-select.all#all] Select all selects every piece and Deselect all clears them", async () => {
    await show(withHouses(createNewGame(), A, B));

    await chooseToolbarItem(page, "Edit", "Select all");
    const selected = bridge().getTerrainSelection();
    await chooseToolbarItem(page, "Edit", "Deselect all");

    expect(selected).toEqual([A, B]);
    expect(bridge().getTerrainSelection()).toEqual([]);
    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[terrain-select.all#all] with no pieces Select all is disabled and Ctrl+A selects nothing", async () => {
    await show(createNewGame(), "Windows");

    await userEvent.keyboard("{Control>}a{/Control}");
    const menu = await openToolbarMenu(page, "Edit");

    expect(isDisabled(menuItem(menu, "Select all"))).toBe(true);
    expect(isDisabled(menuItem(menu, "Deselect all"))).toBe(true);
    expect(bridge().getTerrainSelection()).toEqual([]);
    expect(bridge().getSelection().ids).toEqual([]);
  });
});
