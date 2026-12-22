import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Object3D } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { initialCamera } from "#/logic/camera.ts";
import { SHOW_DEPLOYMENT_STORAGE_KEY } from "#/logic/show-deployment.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { createInNewGameDialog, newGameDialog, newGameField, startNewGame } from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, menuItem, openToolbarMenu } from "./toolbar.ts";
import { canvasElement, frames, mountedCamera } from "./view-helpers.ts";

const SHOW = "Show deployment";

function drawn(object: Object3D): boolean {
  for (let at: Object3D | null = object; at !== null; at = at.parent) {
    if (!at.visible) {
      return false;
    }
  }
  return true;
}

function zonesDrawn(): boolean[] {
  const found: boolean[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith("deploy-zone:")) {
      found.push(drawn(object));
    }
  });
  return found;
}

/** Whether "Show deployment" is checked; closes the menus after reading it. */
async function showChecked(): Promise<boolean> {
  const table = await openToolbarMenu(page, "Game", "Table");
  const checked = menuItem(table, SHOW).getAttribute("aria-checked") === "true";
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return checked;
}

async function chooseInGameList(pack: string): Promise<void> {
  await userEvent.click(newGameField());
  await userEvent.click(page.getByRole("option", { name: pack, exact: true }));
  await expect.element(newGameField()).toHaveTextContent(pack);
}

async function gameListOptions(): Promise<string[]> {
  await userEvent.click(newGameField());
  await expect.element(page.getByRole("listbox")).toBeVisible();
  const names = page
    .getByRole("option")
    .elements()
    .map((option) => option.textContent?.trim() ?? "");
  await userEvent.keyboard("{Escape}");
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
  return names;
}

describe("the New game dialog", () => {
  let store: AppStore;
  let selection: SelectionStore;
  let camera: CameraStore;

  /** A new Generic game whose 3D view, under the 48 px toolbar, is 1280 × 720 px. */
  async function show(showDeployment = true) {
    await page.viewport(1280, 768);
    await resetTheme();
    localStorage.setItem(SHOW_DEPLOYMENT_STORAGE_KEY, String(showDeployment));
    store = createAppStore(createNewGame());
    selection = createSelectionStore();
    camera = createCameraStore();
    await render(<App store={store} selection={selection} camera={camera} />);
    await mountedCamera();
    await expect.poll(() => canvasElement().getBoundingClientRect().height).toBe(720);
  }

  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[pack.new-dialog#open] New game opens the dialog on Generic, offering Generic then Triumph!", async () => {
    await show();

    await chooseToolbarItem(page, "Game", "New game");

    await expect.element(newGameDialog()).toBeVisible();
    await expect.element(newGameField()).toHaveTextContent("Generic");
    expect(await gameListOptions()).toEqual(["Generic", "Triumph!"]);
    await expect
      .element(newGameDialog().getByRole("button", { name: "Create", exact: true }))
      .toBeVisible();
    await expect
      .element(newGameDialog().getByRole("button", { name: "Cancel", exact: true }))
      .toBeVisible();
  });

  it("[pack.new-dialog#create] Create with Triumph! closes the dialog and shows a new Triumph! game", async () => {
    await show();

    await startNewGame(page, "Triumph!");

    expect(store.getState()).toMatchObject({ game: "triumph", stands: [], units: [] });
    expect(store.getState().table).toEqual({ width: 960, depth: 640, mat: "grass" });
    await chooseToolbarItem(page, "Game", "New game");
    await expect.element(newGameField()).toHaveTextContent("Triumph!");
  });

  it("[pack.new-dialog#cancel] Cancel and Escape close the dialog and change nothing", async () => {
    await show();
    selection.dispatch({ type: "added", unitId: store.getState().units[0]?.id ?? "" });
    const state = store.getState();
    const history = store.getHistory();
    const selected = selection.getSelection();

    await chooseToolbarItem(page, "Game", "New game");
    await chooseInGameList("Triumph!");
    await userEvent.click(newGameDialog().getByRole("button", { name: "Cancel", exact: true }));
    await expect.element(newGameDialog()).not.toBeInTheDocument();
    await chooseToolbarItem(page, "Game", "New game");
    await expect.element(newGameField()).toHaveTextContent("Generic");
    await chooseInGameList("Triumph!");
    await userEvent.keyboard("{Escape}");
    await expect.element(newGameDialog()).not.toBeInTheDocument();

    expect(store.getState()).toBe(state);
    expect(store.getHistory()).toBe(history);
    expect(selection.getSelection()).toEqual(selected);
  });

  it("[pack.new-game#shown] a new Triumph! game checks Show deployment, shows both zones and frames its table", async () => {
    await show(false);
    expect(await showChecked()).toBe(false);
    camera.setParams({ ...camera.getParams(), focus: { x: 500, y: 200 } });
    await frames(2);

    await chooseToolbarItem(page, "Game", "New game");
    await createInNewGameDialog("Triumph!");

    expect(await showChecked()).toBe(true);
    await expect.poll(zonesDrawn).toEqual([true, true]);
    const overview = initialCamera({ width: 960, depth: 640 }, { width: 1280, height: 720 });
    await expect.poll(() => camera.getParams().focus).toEqual(overview.focus);
    expect(camera.getParams().distance).toBeCloseTo(overview.distance, 3);
    expect(camera.getParams()).toMatchObject({ yaw: overview.yaw, pitch: overview.pitch });
  });
});
