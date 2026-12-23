import { encodeGameFile } from "@wargaming/core/game-file.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { createInNewGameDialog, newGameDialog } from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, menuItem, menuLabels, openToolbarMenu } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

type Download = { text: string; name: string };

const DISCARD_TITLE = "Discard unsaved changes?";
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const hint = (item: Element) =>
  item.querySelector('[data-slot="dropdown-menu-shortcut"]')?.textContent ?? undefined;
const discardDialog = () => page.getByRole("dialog", { name: DISCARD_TITLE });

describe("the Game menu", () => {
  let store: AppStore;
  let selection: SelectionStore;
  let downloads: Download[];

  async function show(now = new Date(2026, 11, 16, 9, 5), platform = "Windows") {
    await resetTheme();
    store = createAppStore(createNewGame());
    selection = createSelectionStore();
    downloads = [];
    const files: GameFiles = {
      download: (text, name) => downloads.push({ text, name }),
      pick: () => Promise.resolve(null),
      now: () => now,
    };
    await render(<App store={store} selection={selection} platform={platform} files={files} />);
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standA()}`)).toBeTruthy();
  }

  function standA(): string {
    return store.getState().stands[0]?.id ?? "";
  }

  function positionOfA() {
    return store.getState().stands.find(({ id }) => id === standA())?.position;
  }

  function moveA(x: number) {
    const result = store.dispatch({
      type: "stand.move",
      args: { standId: standA(), to: { x, y: 0 } },
    });
    expect(result.ok).toBe(true);
  }

  async function choose(item: string) {
    await chooseToolbarItem(page, "Game", item);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Control}");
  });

  it("[file.menu#items] New game, Save game (Ctrl+S) and Load game… (Ctrl+O), enabled in measure mode, then Table, Units and Theme", async () => {
    await show();
    await userEvent.click(toolbarButton("Ruler"));

    const menu = await openToolbarMenu(page, "Game");

    const items = ["New game", "Save game", "Load game…", "Table", "Units", "Theme"];
    expect(menuLabels(menu).filter((label) => items.includes(label))).toEqual(items);
    for (const label of ["New game", "Save game", "Load game…"]) {
      expect(menuItem(menu, label).getAttribute("aria-disabled")).toBeNull();
    }
    for (const label of ["Table", "Units", "Theme"]) {
      expect(menuItem(menu, label).getAttribute("aria-haspopup")).toBe("menu");
    }
    expect(hint(menuItem(menu, "Save game"))).toBe("Ctrl+S");
    expect(hint(menuItem(menu, "Load game…"))).toBe("Ctrl+O");
    expect(hint(menuItem(menu, "New game"))).toBeUndefined();
  });

  it("[file.menu] Save game and Load game… read ⌘S and ⌘O on macOS", async () => {
    await show(undefined, "MacIntel");

    const menu = await openToolbarMenu(page, "Game");

    expect(hint(menuItem(menu, "Save game"))).toBe("⌘S");
    expect(hint(menuItem(menu, "Load game…"))).toBe("⌘O");
  });

  it("[file.save#name] Save game downloads wargame-2026-12-16-0905.json and changes nothing", async () => {
    await show(new Date(2026, 11, 16, 9, 5));
    moveA(100);
    const state = store.getState();
    const { commands, step } = store.getHistory();

    await choose("Save game");

    expect(downloads.map(({ name }) => name)).toEqual(["wargame-2026-12-16-0905.json"]);
    expect(store.getState()).toBe(state);
    expect(store.getHistory()).toMatchObject({ commands, step, saved: step });
    expect(downloads[0]?.text).toBe(encodeGameFile(store.getHistory()));
  });

  it("[file.save#shortcut] Ctrl+S downloads one game file and prevents the browser's save", async () => {
    await show();
    const event = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true });

    window.dispatchEvent(event);

    expect(downloads).toHaveLength(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("[file.new-game#new] New game after a save replaces the game, its history and the selection", async () => {
    await show();
    const oldId = standA();
    moveA(100);
    moveA(200);
    await choose("Save game");
    selection.dispatch({ type: "added", unitId: store.getState().units[0]?.id ?? "" });

    await choose("New game");
    expect(discardDialog().query()).toBeNull();
    await createInNewGameDialog("Generic");

    const { stands } = store.getState();
    expect(stands.map(({ position }) => position)).toEqual([{ x: 0, y: 0 }]);
    expect(stands[0]?.id).not.toBe(oldId);
    expect(store.getHistory().commands).toEqual([]);
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();
    expect(selection.getSelection().ids).toEqual([]);
  });

  it("[file.unsaved#clean] New game on an untouched game opens the New game dialog, not Discard", async () => {
    await show();

    await choose("New game");

    await expect.element(newGameDialog()).toBeVisible();
    expect(discardDialog().query()).toBeNull();
  });

  it("[file.unsaved#changed] New game after a move asks first: Cancel keeps it, Discard opens New game, Create replaces it", async () => {
    await show();
    const oldId = standA();
    moveA(100);

    await choose("New game");
    await expect.element(discardDialog()).toBeVisible();
    await userEvent.click(discardDialog().getByRole("button", { name: "Cancel" }));
    await expect.element(discardDialog()).not.toBeInTheDocument();
    expect(page.getByRole("dialog").query()).toBeNull();
    expect(standA()).toBe(oldId);
    expect(positionOfA()).toEqual({ x: 100, y: 0 });

    await choose("New game");
    await expect.element(discardDialog()).toBeVisible();
    await userEvent.click(discardDialog().getByRole("button", { name: "Discard" }));
    await expect.element(discardDialog()).not.toBeInTheDocument();
    await expect.element(newGameDialog()).toBeVisible();
    expect(standA()).toBe(oldId);
    expect(positionOfA()).toEqual({ x: 100, y: 0 });
    await createInNewGameDialog("Generic");
    expect(standA()).not.toBe(oldId);
    expect(positionOfA()).toEqual({ x: 0, y: 0 });
  });
});
