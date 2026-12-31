import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { PlayersDialog } from "#/shell/players-dialog.tsx";
import { renderDialog } from "./dialog-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const dialog = () => page.getByRole("dialog", { name: "Players" });
const rows = () => dialog().getByRole("listitem");
const row = (index: number) => rows().nth(index);
const nameField = (index: number) => row(index).getByRole("textbox", { name: "Name" });
const colourField = (index: number) => row(index).getByRole("combobox", { name: "Colour" });
const removeButton = (index: number) => row(index).getByRole("button", { name: "Remove" });
const rowText = (index: number, text: string) => row(index).getByText(text, { exact: true });
const dialogText = (text: string) => dialog().getByText(text, { exact: true }).elements();
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

const NO_UNITS: GameState = { ...createNewGame(), stands: [], units: [] };

describe('the "Players" dialog', () => {
  let store: AppStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function setUp(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
  }

  async function showDialog(game: GameState = createNewGame()) {
    await setUp(game);
    await renderDialog((opened) => <PlayersDialog {...opened} store={store} />);
    await expect.element(dialog()).toBeVisible();
  }

  async function showApp() {
    await setUp(createNewGame());
    await render(<App store={store} />);
    await mountedCamera();
  }

  afterEach(() => unsubscribe());

  async function openPlayers() {
    await chooseToolbarItem(page, "Game", "Players…");
    await expect.element(dialog()).toBeVisible();
  }

  async function setName(index: number, text: string) {
    await userEvent.clear(nameField(index));
    if (text !== "") {
      await userEvent.type(nameField(index), text);
    }
  }

  const names = () => playersOf(store.getState()).map(({ name }) => name);

  it("[player.dialog#generic] shows Player 1, Red, 1 unit and Player 2, Blue, No units, each with Remove, and Add player", async () => {
    await showDialog();

    expect(rows().elements()).toHaveLength(2);
    await expect.element(nameField(0)).toHaveValue("Player 1");
    await expect.element(colourField(0)).toHaveTextContent("Red");
    await expect.element(rowText(0, "1 unit")).toBeVisible();
    await expect.element(nameField(1)).toHaveValue("Player 2");
    await expect.element(colourField(1)).toHaveTextContent("Blue");
    await expect.element(rowText(1, "No units")).toBeVisible();
    await expect.element(removeButton(0)).toBeInTheDocument();
    await expect.element(removeButton(1)).toBeInTheDocument();
    await expect.element(dialogButton("Add player")).toBeVisible();
    expect(dialog().getByText("Faction").elements()).toEqual([]);
  });

  it("[player.dialog#generic] a pack whose fewest and most players are equal, Triumph!, has no Remove and no Add player", async () => {
    await showDialog(newGameFor(PACKS.triumph, () => "x".repeat(21)));

    expect(rows().elements()).toHaveLength(2);
    expect(dialog().getByRole("button", { name: "Remove" }).elements()).toEqual([]);
    expect(dialog().getByRole("button", { name: "Add player" }).elements()).toEqual([]);
  });

  it("[player.dialog-add#third] Add player adds a third row reading Player 3, Green and No units", async () => {
    await showDialog();

    await userEvent.click(dialogButton("Add player"));

    await expect.element(nameField(2)).toHaveValue("Player 3");
    await expect.element(colourField(2)).toHaveTextContent("Green");
    await expect.element(rowText(2, "No units")).toBeVisible();
  });

  it("[player.dialog-add#refill] removing the first row and adding one saves Player 2 in seat 2, then Player 1 in seat 1", async () => {
    await showDialog(NO_UNITS);

    await userEvent.click(removeButton(0));
    await userEvent.click(dialogButton("Add player"));
    await userEvent.click(dialogButton("Save"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "players.set",
        args: {
          players: [
            { seat: 2, name: "Player 2", colour: "blue" },
            { seat: 1, name: "Player 1", colour: "red" },
          ],
        },
      },
    ]);
  });

  it("[player.dialog-add#limits] Remove is disabled for a player with units and for the last row; Add player at eight rows", async () => {
    await showDialog();

    await expect.element(removeButton(0)).toBeDisabled();
    await expect.element(removeButton(1)).toBeEnabled();
    await userEvent.click(removeButton(1));
    expect(rows().elements()).toHaveLength(1);
    await expect.element(removeButton(0)).toBeDisabled();

    for (let added = 0; added < 7; added++) {
      await userEvent.click(dialogButton("Add player"));
    }

    expect(rows().elements()).toHaveLength(8);
    await expect.element(dialogButton("Add player")).toBeDisabled();
  });

  it("[player.dialog-add#limits] eight rows fit at 1280 × 800, and the last Name can be typed and saved with Enter", async () => {
    await showDialog(NO_UNITS);
    for (let added = 0; added < 6; added++) {
      await userEvent.click(dialogButton("Add player"));
    }
    const box = dialog().element().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);

    await userEvent.fill(nameField(7), "Hal");
    await userEvent.keyboard("{Enter}");

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(names().at(-1)).toBe("Hal");
  });

  it("[player.dialog-colour#swap] giving Player 1 Blue gives Player 2 Red", async () => {
    await showDialog();

    await userEvent.click(colourField(0));
    const options = page.getByRole("option");
    expect(options.elements().map((option) => option.textContent?.trim())).toEqual([
      "Red",
      "Blue",
      "Green",
      "Purple",
      "Orange",
      "Pink",
      "Brown",
      "Grey",
    ]);
    await userEvent.click(page.getByRole("option", { name: "Blue", exact: true }));

    await expect.element(colourField(0)).toHaveTextContent("Blue");
    await expect.element(colourField(1)).toHaveTextContent("Red");
  });

  it("[player.dialog-names#invalid] a blank, then a repeated second name shows its message and disables Save; Ann clears it", async () => {
    await showDialog();

    await setName(1, "  ");
    await expect.element(rowText(1, "Enter a name of 1 to 40 characters.")).toBeVisible();
    await expect.element(dialogButton("Save")).toBeDisabled();

    await setName(1, "Player 1 ");
    await expect.element(rowText(1, "Another player has this name.")).toBeVisible();
    expect(row(0).getByText("Another player has this name.").elements()).toEqual([]);
    await expect.element(dialogButton("Save")).toBeDisabled();

    await setName(1, "Ann");
    await expect.element(dialogButton("Save")).toBeEnabled();
    expect(dialogText("Enter a name of 1 to 40 characters.")).toEqual([]);
    expect(dialogText("Another player has this name.")).toEqual([]);
  });

  it("[player.dialog-save#save] Save applies one players.set with Ann, Player 2 and Player 3, undone in one step", async () => {
    await showApp();
    await openPlayers();

    await setName(0, " Ann ");
    await userEvent.click(dialogButton("Add player"));
    await userEvent.click(dialogButton("Save"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set"]);
    expect(names()).toEqual(["Ann", "Player 2", "Player 3"]);

    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Undo" }));

    expect(names()).toEqual(["Player 1", "Player 2"]);
    expect(store.getState().players).toBeUndefined();
  });

  it("[player.dialog-save#nothing] Save with no change, Cancel and Escape close the dialog and apply nothing", async () => {
    await showApp();
    await openPlayers();
    await userEvent.click(dialogButton("Save"));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openPlayers();
    await setName(0, "Ann");
    await userEvent.click(dialogButton("Cancel"));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openPlayers();
    await expect.element(nameField(0)).toHaveValue("Player 1");
    await setName(0, "Ann");
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(applied).toEqual([]);
    expect(names()[0]).toBe("Player 1");
  });
});
