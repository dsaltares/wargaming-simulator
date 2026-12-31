import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { PlayersDialog } from "#/shell/players-dialog.tsx";
import { renderDialog } from "#test/browser/dialog-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { annAndBo } from "#test/fixtures/triumph-armies.ts";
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
    await renderDialog((opened) => <PlayersDialog {...opened} store={store} />);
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

  it("[army.import-dialog#valid] by keyboard: the sample list shows its summary and faction, Enter imports it without saving the Players form, and focus goes back", async () => {
    await show();
    importButton(0).element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(importDialog()).toBeVisible();
    await expect.element(field()).toHaveFocus();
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

    await userEvent.tab();
    await userEvent.tab();
    await expect.element(button(importDialog, "Import")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(players()).toBeVisible();
    await expect.element(importButton(0)).toHaveFocus();
    await expect.element(row(0).getByText("List: Kish at dawn", { exact: true })).toBeVisible();
    expect(applied).toEqual([]);

    await openImport(0);
    await expect.element(field()).toHaveValue("");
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
});
