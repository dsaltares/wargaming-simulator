import { gameOf } from "@wargaming/core/model/game-id.ts";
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
import {
  createInNewGameDialog,
  newGameDialog,
  newGameField,
  setUpBattleField,
  startNewGame,
} from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, menuItem, openToolbarMenu } from "./toolbar.ts";
import { canvasElement, frames, mountedCamera } from "./view-helpers.ts";

const SHOW = "Show deployment";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const discardDialog = () => page.getByRole("dialog", { name: "Discard unsaved changes?" });
const button = (scope: ReturnType<typeof page.getByRole>, name: string) =>
  scope.getByRole("button", { name, exact: true });

function currentStep(): string | undefined {
  return wizard()
    .getByRole("listitem")
    .elements()
    .find((item) => item.getAttribute("aria-current") === "step")
    ?.textContent?.trim();
}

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

    expect(wizard().query()).toBeNull();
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

  it("[pack.new-dialog-setup#checked] Create with Set up the battle checked opens the wizard at Topography on the new game, and Cancel leaves it as created", async () => {
    await show();

    await chooseToolbarItem(page, "Game", "New game");
    expect(setUpBattleField().query()).toBeNull();
    await chooseInGameList("Triumph!");
    await expect.element(setUpBattleField()).toBeChecked();
    await userEvent.click(button(newGameDialog(), "Create"));

    await expect.element(newGameDialog()).not.toBeInTheDocument();
    await expect.element(wizard()).toBeVisible();
    expect(currentStep()).toBe("1. Topography");
    expect(store.getState()).toMatchObject({ game: "triumph", stands: [], units: [] });
    const created = store.getState();
    const history = store.getHistory();
    await userEvent.click(button(wizard(), "Cancel"));
    await expect.element(wizard()).not.toBeInTheDocument();
    expect(store.getState()).toBe(created);
    expect(store.getHistory()).toBe(history);
  });

  it("[pack.new-dialog-setup#checked] the checkbox comes and goes with Triumph!, and Create on Generic opens no wizard", async () => {
    await show();

    await chooseToolbarItem(page, "Game", "New game");
    await chooseInGameList("Triumph!");
    await expect.element(setUpBattleField()).toBeChecked();
    await chooseInGameList("Generic");
    await expect.element(setUpBattleField()).not.toBeInTheDocument();
    await chooseInGameList("Triumph!");
    await expect.element(setUpBattleField()).toBeChecked();
    await chooseInGameList("Generic");
    await userEvent.click(button(newGameDialog(), "Create"));

    await expect.element(newGameDialog()).not.toBeInTheDocument();
    expect(wizard().query()).toBeNull();
    expect(gameOf(store.getState())).toBe("generic");
  });

  it("[pack.new-dialog-setup#checked] the wizard opened by Create is the Table menu's, which opens it again, and unsaved changes are still asked about", async () => {
    await show();
    await chooseToolbarItem(page, "Game", "New game");
    await chooseInGameList("Triumph!");
    await userEvent.click(button(newGameDialog(), "Create"));
    await expect.element(wizard()).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(wizard()).not.toBeInTheDocument();

    await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
    await expect.element(wizard()).toBeVisible();
    expect(currentStep()).toBe("1. Topography");
    await userEvent.keyboard("{Escape}");
    await expect.element(wizard()).not.toBeInTheDocument();

    store.dispatch({ type: "table.set-mat", args: { mat: "forest-floor" } });
    await chooseToolbarItem(page, "Game", "New game");
    await expect.element(discardDialog()).toBeVisible();
    expect(newGameDialog().query()).toBeNull();
  });

  it("[pack.new-dialog-setup#unchecked] Create with Set up the battle unchecked shows the new game alone, and the reopened dialog has it checked", async () => {
    await show();

    await chooseToolbarItem(page, "Game", "New game");
    await chooseInGameList("Triumph!");
    await userEvent.click(setUpBattleField());
    await expect.element(setUpBattleField()).not.toBeChecked();
    await userEvent.click(button(newGameDialog(), "Create"));

    await expect.element(newGameDialog()).not.toBeInTheDocument();
    expect(store.getState().game).toBe("triumph");
    expect(page.getByRole("dialog").query()).toBeNull();
    await chooseToolbarItem(page, "Game", "New game");
    await expect.element(newGameField()).toHaveTextContent("Triumph!");
    await expect.element(setUpBattleField()).toBeChecked();
  });
});
