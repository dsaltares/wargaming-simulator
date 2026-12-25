import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";
import { annAndBo, annWithLosses } from "#test/fixtures/triumph-armies.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

const players = () => page.getByRole("dialog", { name: "Players" });
const importDialog = () => page.getByRole("dialog", { name: "Import list" });
const row = (index: number) => players().getByRole("listitem").nth(index);
const importButton = (index: number) =>
  row(index).getByRole("button", { name: "Import list…", exact: true });
const factionField = (index: number) => row(index).getByRole("combobox", { name: "Faction" });
const field = () => importDialog().getByRole("textbox", { name: "Army list" });
const button = (dialog: typeof players, name: string) =>
  dialog().getByRole("button", { name, exact: true });
const status = () => importDialog().getByRole("status");
const statusLines = () =>
  [...status().element().querySelectorAll("p")].map((line) => line.textContent);

const UNMATCHED = SAMPLE.replace(/("code": "SS",[\s\S]*?"stands": )3/, "$12");

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

describe('"Import list…" in the "Players" dialog', () => {
  let store: AppStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState = newTriumphGame()) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Players…");
    await expect.element(players()).toBeVisible();
  }

  afterEach(() => unsubscribe());

  async function openImport(index: number) {
    await userEvent.click(importButton(index));
    await expect.element(importDialog()).toBeVisible();
  }

  async function importList(index: number, text = SAMPLE) {
    await openImport(index);
    await userEvent.fill(field(), text);
    await userEvent.click(button(importDialog, "Import"));
    await expect.element(importDialog()).not.toBeInTheDocument();
  }

  it("[army.import-dialog#valid] Import is disabled at first, then the sample list shows its summary and faction", async () => {
    await show();
    await openImport(0);

    await expect.element(importDialog().getByText("For Player 1.")).toBeVisible();
    await expect
      .element(
        importDialog().getByText(
          'In Triumph! Army Builder choose "Copy as text…", then "JSON", and paste it here.',
        ),
      )
      .toBeVisible();
    await expect.element(field()).toHaveValue("");
    await expect.element(button(importDialog, "Import")).toBeDisabled();

    await userEvent.fill(field(), SAMPLE);

    await expect.element(button(importDialog, "Import")).toBeEnabled();
    await expect
      .poll(statusLines)
      .toEqual(["Kish at dawn: 12 stands, 42.5 points", "Gilgamesh Era Sumerian (2799–2334 BC)"]);
  });

  it("[army.import-dialog#unmatched] a card that isn't counted is named, and Import is enabled", async () => {
    await show();
    await openImport(0);

    await userEvent.fill(field(), UNMATCHED);

    await expect
      .poll(statusLines)
      .toEqual([
        "Kish at dawn: 12 stands, 39.5 points",
        "Gilgamesh Era Sumerian (2799–2334 BC)",
        `"Shower Shooting" isn't counted in the points: its stands aren't clear.`,
      ]);
    await expect.element(button(importDialog, "Import")).toBeEnabled();
  });

  it("[army.import-errors#messages] a text that isn't a list shows its message and disables Import; emptied, nothing", async () => {
    await show();
    await openImport(0);

    await userEvent.fill(field(), "Kish");

    await expect.poll(statusLines).toEqual(["This isn't a list from Triumph! Army Builder."]);
    await expect.element(field()).toHaveAttribute("aria-invalid", "true");
    await expect.element(button(importDialog, "Import")).toBeDisabled();

    await userEvent.clear(field());

    await expect.poll(statusLines).toEqual([]);
    await expect.element(button(importDialog, "Import")).toBeDisabled();
  });

  it("[army.import-replaces#warning] says what each player's import replaces", async () => {
    await show(annAndBo());

    await openImport(0);
    await expect
      .element(
        importDialog().getByText("This replaces Ann's army: 15 stands, 4 of them on the table."),
      )
      .toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(importDialog()).not.toBeInTheDocument();

    await openImport(1);
    await expect
      .element(
        importDialog().getByText("This replaces Bo's army: 1 stand, 1 of them on the table."),
      )
      .toBeVisible();
  });

  it("[army.lost-import#fresh] importing over losses warns of them and leaves a fresh army", async () => {
    await show(annWithLosses());

    await openImport(0);
    await expect
      .element(
        importDialog().getByText("This replaces Ann's army: 13 stands, 1 of them on the table."),
      )
      .toBeVisible();
    await userEvent.fill(field(), SAMPLE);
    await userEvent.click(button(importDialog, "Import"));
    await expect.element(importDialog()).not.toBeInTheDocument();
    await userEvent.click(button(players, "Save"));
    await expect.element(players()).not.toBeInTheDocument();

    const army = armyOf(store.getState(), 1);
    expect(army?.offTable).toHaveLength(12);
    expect(army?.offTable.every(({ place }) => place === "reserve")).toBe(true);
    expect(army?.lostCamps).toBeUndefined();
  });

  it("[army.players-dialog#save] the row shows the list until Save, which applies players.set then army.import", async () => {
    await show();
    const before = new Set(store.getState().stands.map(({ id }) => id));

    await importList(0);

    await expect
      .element(factionField(0))
      .toHaveTextContent("Gilgamesh Era Sumerian (2799–2334 BC)");
    await expect.element(row(0).getByText("List: Kish at dawn", { exact: true })).toBeVisible();
    await expect.element(players()).toBeVisible();
    expect(applied).toEqual([]);

    await userEvent.click(button(players, "Save"));

    await expect.element(players()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set", "army.import"]);
    expect(playersOf(store.getState())[0]?.faction).toBe("1b");
    const army = armyOf(store.getState(), 1);
    expect(army?.list?.name).toBe("Kish at dawn");
    expect(army?.offTable).toHaveLength(12);
    expect(army?.offTable.every(({ place }) => place === "reserve")).toBe(true);
    const ids = new Set(army?.offTable.map(({ id }) => id));
    expect(ids.size).toBe(12);
    expect([...ids].some((id) => before.has(id))).toBe(false);

    store.undo();

    expect(playersOf(store.getState())[0]?.faction).toBe("1b");
    expect(armyOf(store.getState(), 1)).toBeUndefined();
  });

  it("[army.players-dialog#save] importing the faction the row already has applies only the army.import", async () => {
    const game = newTriumphGame();
    await show({
      ...game,
      players: [
        { seat: 1, name: "Player 1", colour: "red", faction: "1b" },
        { seat: 2, name: "Player 2", colour: "blue" },
      ],
    });

    await importList(0);
    await userEvent.click(button(players, "Save"));

    await expect.element(players()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["army.import"]);
  });

  it("[army.players-dialog#forget] another faction forgets the import; Save applies only players.set with 1a", async () => {
    await show();
    await importList(0);

    await userEvent.click(factionField(0));
    await userEvent.type(
      page.getByRole("combobox", { name: "Search army lists" }),
      "early sumerian",
    );
    await userEvent.click(page.getByRole("option", { name: "Early Sumerian (3000–2800 BC)" }));
    await expect.element(row(0).getByText("List: Kish at dawn")).not.toBeInTheDocument();
    await userEvent.click(button(players, "Save"));

    await expect.element(players()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set"]);
    expect(playersOf(store.getState())[0]?.faction).toBe("1a");
  });

  it("[army.players-dialog#forget] Cancel after an import applies no command", async () => {
    await show();
    await importList(0);

    await userEvent.click(button(players, "Cancel"));

    await expect.element(players()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
  });

  it("[army.import-dialog#valid] by keyboard: Enter imports without saving the Players form, and focus goes back", async () => {
    await show();
    importButton(0).element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(importDialog()).toBeVisible();
    await expect.element(field()).toHaveFocus();
    await userEvent.fill(field(), SAMPLE);

    await userEvent.tab();
    await userEvent.tab();
    await expect.element(button(importDialog, "Import")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(players()).toBeVisible();
    await expect.element(importButton(0)).toHaveFocus();
    await expect.element(row(0).getByText("List: Kish at dawn", { exact: true })).toBeVisible();
    expect(applied).toEqual([]);
  });

  it("[army.import-dialog#valid] Escape and Cancel close only the Import list dialog", async () => {
    await show();
    await openImport(0);
    await userEvent.keyboard("{Escape}");
    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(players()).toBeVisible();
    await expect.element(importButton(0)).toHaveFocus();

    await openImport(0);
    await userEvent.click(button(importDialog, "Cancel"));
    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(players()).toBeVisible();
    await expect.element(factionField(0)).toHaveTextContent("No faction");
  });

  it("[army.import-dialog#valid] reopening starts empty, and a second import replaces the first before Save", async () => {
    await show();
    await importList(0);

    await openImport(0);
    await expect.element(field()).toHaveValue("");
    await userEvent.fill(field(), SAMPLE.replace('"listName": "Kish at dawn"', '"listName": "Ur"'));
    await userEvent.click(button(importDialog, "Import"));
    await expect.element(row(0).getByText("List: Ur", { exact: true })).toBeVisible();
    await userEvent.click(button(players, "Save"));

    await expect.element(players()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set", "army.import"]);
    expect(armyOf(store.getState(), 1)?.list?.name).toBe("Ur");
  });

  it("[army.import-dialog#valid] a long list scrolls inside the field, and both dialogs fit 1280 × 800", async () => {
    await show(annAndBo());
    await openImport(0);

    await userEvent.fill(field(), SAMPLE);

    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(2);
    const textarea = field().element();
    expect(textarea.scrollHeight).toBeGreaterThan(textarea.clientHeight);
    // The "Players" dialog is hidden from the accessibility tree while the other is open.
    for (const dialog of document.querySelectorAll('[role="dialog"]')) {
      const box = dialog.getBoundingClientRect();
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
      expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    }
  });

  it("[army.players-dialog#save] a row whose player has a list shows it", async () => {
    await show(annAndBo());

    await expect.element(row(0).getByText("List: Ur", { exact: true })).toBeVisible();
  });

  it("[army.players-dialog#save] a Generic game has no Import list…", async () => {
    await resetTheme();
    store = createAppStore(newGameFor(PACKS.generic, () => "x".repeat(21)));
    await render(<App store={store} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Players…");
    await expect.element(players()).toBeVisible();

    expect(players().getByRole("button", { name: "Import list…" }).elements()).toEqual([]);
  });
});
