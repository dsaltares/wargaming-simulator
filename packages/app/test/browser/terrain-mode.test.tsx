import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf, selectedStands } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

function toolbarButton(name: string) {
  return page.getByRole("toolbar").getByRole("button", { name, exact: true });
}

function terrainPressed(): boolean {
  return toolbarButton("Terrain").element().getAttribute("aria-pressed") === "true";
}

function handleShown(): boolean {
  return getScene()?.getObjectByName("rotate-handle")?.visible === true;
}

function unitLabelShown(): boolean {
  return document.querySelector<HTMLElement>('[data-testid="unit-label"]')?.hidden === false;
}

describe("terrain mode", () => {
  let store: AppStore;
  let view: Camera;
  let selection: SelectionStore;

  async function show(game: GameState = createNewGame()) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore();
    await render(<App store={store} selection={selection} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function standAt(): TablePoint {
    return store.getState().stands[0]?.position ?? { x: Number.NaN, y: Number.NaN };
  }

  async function clickAt(point: TablePoint) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
  }

  async function selectTheUnit() {
    await clickAt(standAt());
    await expect.poll(selectedStands).toHaveLength(1);
  }

  async function turnOn() {
    await userEvent.click(toolbarButton("Terrain"));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[terrain-mode.toggle#button-key] Terrain, T, T: pressed, not pressed, pressed", async () => {
    await show();
    expect(terrainPressed()).toBe(false);
    expect(bridge().getTerrainMode()).toBe(false);
    const seen: boolean[] = [];

    await userEvent.click(toolbarButton("Terrain"));
    seen.push(terrainPressed());
    for (const _ of [1, 2]) {
      await userEvent.keyboard("{KeyT}");
      await frames(1);
      seen.push(terrainPressed());
    }

    expect(seen).toEqual([true, false, true]);
    expect(bridge().getTerrainMode()).toBe(true);
    expect(bridge().getTerrainSelection()).toEqual([]);
  });

  it("[terrain-mode.toggle#button-key] T does nothing while the Theme menu is open", async () => {
    await show();
    await userEvent.click(toolbarButton("Theme"));
    await expect.element(page.getByRole("menu")).toBeVisible();

    await userEvent.keyboard("{KeyT}");

    expect(bridge().getTerrainMode()).toBe(false);
  });

  it("[terrain-mode.switch#measure] Terrain clears the selection and measure mode; Ruler leaves terrain mode", async () => {
    await show();
    await selectTheUnit();
    await userEvent.click(toolbarButton("Range"));

    await userEvent.click(toolbarButton("Terrain"));

    expect(bridge().getTerrainMode()).toBe(true);
    expect(bridge().getSelection().ids).toEqual([]);
    expect(bridge().getMeasurement()).toBeNull();

    await userEvent.click(toolbarButton("Ruler"));

    expect(bridge().getTerrainMode()).toBe(false);
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
    await expect.poll(terrainPressed).toBe(false);
  });

  it("[terrain-mode.switch#measure] M leaves terrain mode too", async () => {
    await show();
    await turnOn();

    await userEvent.keyboard("{KeyM}");

    expect(bridge().getTerrainMode()).toBe(false);
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });

  it("New game and Add unit turn terrain mode off", async () => {
    await show();
    await turnOn();
    await userEvent.click(toolbarButton("Game"));
    await userEvent.click(page.getByRole("menuitem", { name: "New game" }));
    await expect.poll(() => bridge().getTerrainMode()).toBe(false);

    await turnOn();
    await userEvent.click(toolbarButton("Add unit"));
    const dialog = page.getByRole("dialog", { name: "Add unit" });
    await userEvent.click(dialog.getByLabelText("Base"));
    await userEvent.click(page.getByRole("menuitem", { name: "Round 25 mm", exact: true }));
    await userEvent.fill(dialog.getByLabelText("Stands"), "1");
    await userEvent.click(dialog.getByRole("radio", { name: "Skirmish" }));
    await userEvent.fill(dialog.getByLabelText("Files"), "1");
    await userEvent.click(dialog.getByRole("button", { name: "Add", exact: true }));

    await expect.poll(() => store.getState().units).toHaveLength(2);
    expect(bridge().getTerrainMode()).toBe(false);
  });

  it("[select.click#select] in terrain mode, clicking a stand selects nothing", async () => {
    await show();
    await turnOn();

    await clickAt(standAt());
    await frames(2);

    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[drag.move#centre] in terrain mode, dragging the stand applies no command and starts no box", async () => {
    await show();
    await turnOn();
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt()), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
    ]);
    await frames(2);
    expect(bridge().getSelectionBox()).toBeNull();
    await userEvent.pointer({
      target,
      coords: pixelOf(view, { x: 300, y: 0 }),
      keys: "[/MouseLeft]",
    });

    expect(bridge().commandCount()).toBe(0);
    expect(standAt()).toEqual({ x: 0, y: 0 });
  });

  it("[rotate.keys#steps] in terrain mode, Ctrl+A selects no unit, Select all is disabled, and E applies no command", async () => {
    await show();
    await turnOn();

    await userEvent.keyboard("{Control>}a{/Control}");
    await userEvent.click(toolbarButton("Select"));
    await expect
      .element(page.getByRole("menuitem", { name: /^Select all/ }))
      .toHaveAttribute("data-disabled");
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{KeyE}");
    await frames(2);

    expect(bridge().getSelection().ids).toEqual([]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[rotate.handle#hidden] in terrain mode the selected unit's handle and its hover label are hidden", async () => {
    await show();
    await selectTheUnit();
    await expect.poll(handleShown).toBe(true);
    await expect.poll(unitLabelShown).toBe(true);

    await userEvent.keyboard("{KeyT}");
    // Only a test can select a unit in terrain mode: the handle must still stay hidden.
    selection.dispatch({ type: "added", unitId: store.getState().units[0]?.id ?? "" });
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, standAt()) });
    await frames(2);

    expect(bridge().getSelection().ids).toHaveLength(1);
    expect(handleShown()).toBe(false);
    expect(unitLabelShown()).toBe(false);
  });
});
