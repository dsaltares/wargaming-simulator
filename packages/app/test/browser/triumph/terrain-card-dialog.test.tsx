import { encodeGameFile } from "@wargaming/core/game-file.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { startNewGame } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  menuLabels,
  openToolbarMenu,
  toolbarItemEnabled,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const dialog = () => page.getByRole("dialog", { name: "Terrain card" });
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });
const showOnTable = () => dialog().getByRole("checkbox", { name: "Show on the table" });
const drawing = () => dialog().getByRole("img");
const noCard = () => dialog().getByText("No card drawn yet.", { exact: true });

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

/** A random source whose draws give the faces in order, each roll followed by its seed. */
function scripted(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  return () => queue.shift() ?? 0;
}

describe('the "Terrain card" dialog', () => {
  let store: AppStore;
  let picks: PickedFile[];

  async function show(game: GameState, random = scripted([1, 1], [2, 5])) {
    await resetTheme();
    store = createAppStore(game);
    picks = [];
    const files: GameFiles = {
      download: () => undefined,
      pick: () => Promise.resolve(picks.shift() ?? null),
      now: () => new Date(2026, 11, 23, 9, 0),
    };
    await render(
      <App store={store} random={random} files={files} prefersReducedMotion={() => true} />,
    );
    await mountedCamera();
  }

  async function openDialog() {
    await chooseToolbarItem(page, "Game", "Table", "Terrain card…");
    await expect.element(dialog()).toBeVisible();
  }

  /** Quicker than a click, which waits for the control to stop moving. */
  async function press(control: Locator, key: string) {
    await expect.element(control).toBeEnabled();
    control.element().focus();
    await userEvent.keyboard(key);
  }

  async function closeDialog() {
    // The dialog's corner "×" is named "Close" too; the footer's comes first.
    await userEvent.click(dialogButton("Close").first());
    await expect.element(dialog()).not.toBeInTheDocument();
  }

  it("[card.dialog#draw] shows No card drawn yet., then card 1 after Draw a card with 1 and 1, and card 1 turned after Turn the card, closing and opening again", async () => {
    await show(newTriumphGame());
    await openDialog();

    await expect.element(noCard()).toBeVisible();

    await userEvent.click(dialogButton("Draw a card"));
    await expect.element(drawing()).toHaveAccessibleName(/^Terrain card 1\. /);
    await expect.element(dialog().getByText("Card 1", { exact: true })).toBeVisible();
    expect(store.getState().rolls).toHaveLength(1);

    await userEvent.click(dialogButton("Turn the card"));
    await closeDialog();
    await openDialog();

    await expect.element(drawing()).toHaveAccessibleName(/^Terrain card 1, turned\. /);
    expect(noCard().elements()).toEqual([]);
  });

  it("[card.dialog#draw] without a card, Turn the card and Show on the table are disabled; Draw a card draws again, not turned", async () => {
    await show(newTriumphGame());
    await openDialog();

    await expect.element(dialogButton("Turn the card")).toBeDisabled();
    await expect.element(showOnTable()).toBeDisabled();
    await expect.element(dialogButton("Draw a card")).toBeEnabled();

    await userEvent.click(dialogButton("Draw a card"));
    await userEvent.click(dialogButton("Turn the card"));
    await userEvent.click(dialogButton("Draw a card"));

    await expect.element(drawing()).toHaveAccessibleName(/^Terrain card 11\. /);
    await expect.element(dialogButton("Turn the card")).toBeEnabled();
    await expect.element(showOnTable()).toBeEnabled();
    expect(store.getState().rolls).toHaveLength(2);
  });

  it("[card.dialog#draw] keeps Show on the table when closed and opened again", async () => {
    await show(newTriumphGame());
    await openDialog();
    await userEvent.click(dialogButton("Draw a card"));

    await userEvent.click(showOnTable());
    await closeDialog();
    await openDialog();

    await expect.element(showOnTable()).toBeChecked();
  });

  it("[card.dialog#draw] starts empty after New game", async () => {
    await show(newTriumphGame());
    await openDialog();
    await press(dialogButton("Draw a card"), "{Enter}");
    await press(showOnTable(), " ");
    await expect.element(showOnTable()).toBeChecked();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();
    store.markSaved();

    await startNewGame(page, "Triumph!");
    await openDialog();

    await expect.element(noCard()).toBeVisible();
    await expect.element(showOnTable()).not.toBeChecked();
  });

  it("[card.dialog#draw] starts empty after Load game…", async () => {
    await show(newTriumphGame());
    await openDialog();
    await userEvent.click(dialogButton("Draw a card"));
    await closeDialog();
    store.markSaved();
    picks.push({ name: "game.json", text: encodeGameFile(store.getHistory()) });

    await chooseToolbarItem(page, "Game", "Load game…");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await openDialog();

    await expect.element(noCard()).toBeVisible();
  });

  it('a Generic game has no "Terrain card…"', async () => {
    await show(createNewGame());

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(menuLabels(table)).not.toContain("Terrain card…");
  });

  it('a Triumph! game on a 1200 × 640 mm table has "Terrain card…" disabled', async () => {
    const triumph = newTriumphGame();
    await show({ ...triumph, table: { ...triumph.table, width: 1200 } });

    expect(await toolbarItemEnabled(page, "Game", "Table", "Terrain card…")).toBe(false);
  });
});
