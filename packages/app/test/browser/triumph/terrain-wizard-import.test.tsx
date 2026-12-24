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
import { annAndBo } from "#test/fixtures/triumph-armies.ts";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

const PLAYER_A = "Player 1 (far edge)";
const PLAYER_B = "Player 2 (near edge)";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const importDialog = () => page.getByRole("dialog", { name: "Import list" });
const button = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
const field = (side: string, label: string) => player(side).getByLabelText(label, { exact: true });
const factionField = (side: string) => player(side).getByRole("combobox", { name: "Faction" });
const importButton = (side: string) =>
  player(side).getByRole("button", { name: "Import list…", exact: true });
const text = (line: string) => wizard().getByText(line, { exact: true });

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

/** A random source whose draws give the faces in order, each roll followed by its seed. */
function scripted(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  return () => queue.shift() ?? 0;
}

async function check(side: string, topography: string) {
  await userEvent.click(player(side).getByRole("checkbox", { name: topography, exact: true }));
}

describe('"Import list…" in the "Set up battle" wizard', () => {
  let store: AppStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function openWizard(game: GameState = newTriumphGame(), random = scripted()) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
    await expect.element(wizard()).toBeVisible();
  }

  afterEach(() => unsubscribe());

  async function openImport(side: string) {
    await userEvent.click(importButton(side));
    await expect.element(importDialog()).toBeVisible();
  }

  async function importList(side: string) {
    await openImport(side);
    await userEvent.fill(importDialog().getByRole("textbox", { name: "Army list" }), SAMPLE);
    await userEvent.click(importDialog().getByRole("button", { name: "Import", exact: true }));
    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(wizard()).toBeVisible();
  }

  it("[army.wizard#roll] the sample list for Player 1 shows 2, 2 and Delta, then Roll applies players.set, army.import for seat 1 and dice.roll", async () => {
    await openWizard(newTriumphGame(), scripted([1, 4]));

    await importList(PLAYER_A);
    await expect
      .element(factionField(PLAYER_A))
      .toHaveTextContent("Gilgamesh Era Sumerian (2799–2334 BC)");
    await expect.element(player(PLAYER_A).getByText("List: Kish at dawn")).toBeVisible();
    await expect.element(field(PLAYER_A, "Invasion rating")).toHaveTextContent("2");
    await expect.element(field(PLAYER_A, "Maneuver rating")).toHaveTextContent("2");
    await expect.element(field(PLAYER_A, "Home topography")).toHaveTextContent("Delta");
    await check(PLAYER_B, "Dry");
    expect(applied).toEqual([]);

    await userEvent.click(button("Roll"));

    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();
    expect(applied.map(({ type }) => type)).toEqual(["players.set", "army.import", "dice.roll"]);
    expect(applied[1]).toMatchObject({ type: "army.import", args: { seat: 1 } });
    expect(armyOf(store.getState(), 1)?.offTable).toHaveLength(12);
    await expect.element(importButton(PLAYER_A)).toBeDisabled();
    await expect.element(importButton(PLAYER_B)).toBeDisabled();
  });

  it("[army.wizard#roll] with both players importing, the far player's first, undoing one by one gives back the game", async () => {
    const before = newTriumphGame();
    await openWizard(before, scripted([3, 3]));

    await importList(PLAYER_A);
    await importList(PLAYER_B);
    await expect.element(player(PLAYER_B).getByText("List: Kish at dawn")).toBeVisible();

    const dialog = wizard().element().getBoundingClientRect();
    expect(dialog.top).toBeGreaterThanOrEqual(0);
    expect(dialog.bottom).toBeLessThanOrEqual(800);
    expect(dialog.right).toBeLessThanOrEqual(1280);
    await expect.element(button("Cancel")).toBeInViewport();

    await userEvent.click(button("Roll"));

    await expect.element(text("A tie. Roll again.")).toBeVisible();
    expect(applied.map(({ type }) => type)).toEqual([
      "players.set",
      "army.import",
      "army.import",
      "dice.roll",
    ]);
    expect(applied.slice(1, 3).map((command) => command.args)).toMatchObject([
      { seat: 1 },
      { seat: 2 },
    ]);
    for (const _ of applied) {
      store.undo();
    }
    expect(store.getState()).toEqual(before);
  });

  it("[army.wizard#roll] after a tie the second Roll applies only its dice.roll", async () => {
    await openWizard(newTriumphGame(), scripted([1, 3], [1, 4]));
    await importList(PLAYER_A);
    await check(PLAYER_B, "Dry");

    await userEvent.click(button("Roll"));
    await expect.element(text("A tie. Roll again.")).toBeVisible();
    const first = applied.length;
    await userEvent.click(button("Roll"));
    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();

    expect(applied.slice(first).map(({ type }) => type)).toEqual(["dice.roll"]);
    expect(armyOf(store.getState(), 1)?.offTable).toHaveLength(12);
  });

  it("[army.wizard#roll] another faction forgets the import, and Roll imports nothing", async () => {
    await openWizard(newTriumphGame(), scripted([1, 4]));
    await importList(PLAYER_A);

    await userEvent.click(factionField(PLAYER_A));
    await userEvent.type(page.getByRole("combobox", { name: "Search army lists" }), "sumerian");
    await userEvent.click(page.getByRole("option", { name: "Early Sumerian (3000–2800 BC)" }));
    await expect.element(player(PLAYER_A).getByText("List: Kish at dawn")).not.toBeInTheDocument();
    await check(PLAYER_B, "Dry");
    await userEvent.click(button("Roll"));

    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();
    expect(applied.map(({ type }) => type)).toEqual(["players.set", "dice.roll"]);
    expect(playersOf(store.getState())[0]?.faction).toBe("1a");
  });

  it("[army.wizard#cancel] Cancel after the import applies no command", async () => {
    await openWizard();
    await importList(PLAYER_A);

    await userEvent.click(button("Cancel"));

    await expect.element(wizard()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
    expect(store.getHistory().commands).toEqual([]);
  });

  it("[army.wizard#cancel] the import dialog says what it replaces, and a player's list shows under Faction", async () => {
    await openWizard({ ...annAndBo(), table: newTriumphGame().table });
    await expect.element(player("Ann (far edge)").getByText("List: Ur")).toBeVisible();

    await openImport("Ann (far edge)");
    await expect
      .element(
        importDialog().getByText("This replaces Ann's army: 15 stands, 4 of them on the table."),
      )
      .toBeVisible();
    await userEvent.keyboard("{Escape}");

    await expect.element(importDialog()).not.toBeInTheDocument();
    await expect.element(wizard()).toBeVisible();
    expect(applied).toEqual([]);
  });
});
