import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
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

const dialog = () => page.getByRole("dialog", { name: "Players" });
const row = (index: number) => dialog().getByRole("listitem").nth(index);
const factionField = (index: number) => row(index).getByRole("combobox", { name: "Faction" });
const searchBox = () => page.getByRole("combobox", { name: "Search army lists" });
const listbox = () => page.getByRole("listbox");
const option = (name: string) => page.getByRole("option", { name, exact: true });
const optionNames = () =>
  page
    .getByRole("option")
    .elements()
    .map((each) => each.textContent?.trim());
const rowLines = (index: number) =>
  [...row(index).element().querySelectorAll("p")].map((line) => line.textContent);

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
}

describe('the Faction field of the "Players" dialog', () => {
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
    await expect.element(dialog()).toBeVisible();
  }

  afterEach(() => unsubscribe());

  async function openFaction(index: number) {
    await userEvent.click(factionField(index));
    await expect.element(searchBox()).toHaveFocus();
  }

  it("[player.dialog#triumph] each row has Name, Colour, Faction and No units, without Remove or Add player", async () => {
    await show({ ...newTriumphGame(), stands: [], units: [] });

    for (const index of [0, 1]) {
      await expect.element(row(index).getByRole("textbox", { name: "Name" })).toBeVisible();
      await expect.element(row(index).getByRole("combobox", { name: "Colour" })).toBeVisible();
      await expect.element(factionField(index)).toHaveTextContent("No faction");
      await expect.element(row(index).getByText("No units", { exact: true })).toBeVisible();
    }
    expect(dialog().getByRole("button", { name: "Remove" }).elements()).toEqual([]);
    expect(dialog().getByRole("button", { name: "Add player" }).elements()).toEqual([]);
  });

  it("[faction.field#choose] typing alexandrian and choosing the list sets the row, and Save stores it", async () => {
    await show();
    await expect.element(factionField(0)).toHaveTextContent("No faction");

    await openFaction(0);
    await userEvent.type(searchBox(), "alexandrian");
    await userEvent.click(option("Alexandrian Macedonian (335–319 BC)"));

    await expect.element(listbox()).not.toBeInTheDocument();
    await expect.element(factionField(0)).toHaveTextContent("Alexandrian Macedonian (335–319 BC)");
    await userEvent.click(dialog().getByRole("button", { name: "Save", exact: true }));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set"]);
    expect(playersOf(store.getState()).map(({ faction }) => faction)).toEqual(["73c", undefined]);
    expect(playersOf(store.getState())[1]).not.toHaveProperty("faction");
  });

  it("[faction.field#choose] opens with No faction, then every list in order, the current choice marked", async () => {
    await show();

    await openFaction(0);

    const names = optionNames();
    expect(names).toHaveLength(657);
    expect(names.slice(0, 3)).toEqual([
      "No faction",
      "Early Sumerian (3000–2800 BC)",
      "Gilgamesh Era Sumerian (2799–2334 BC)",
    ]);
    expect(names.at(-1)).toBe("California Coastal First Nations (1100–1770 AD)");
    await expect.element(option("No faction")).toHaveAttribute("aria-selected", "true");
  });

  it("[faction.field#none] choosing No faction and saving leaves the state without players", async () => {
    const game = newTriumphGame();
    await show({
      ...game,
      players: [
        { seat: 1, name: "Player 1", colour: "red", faction: "73c" },
        { seat: 2, name: "Player 2", colour: "blue" },
      ],
    });
    await expect.element(factionField(0)).toHaveTextContent("Alexandrian Macedonian (335–319 BC)");

    await openFaction(0);
    await expect
      .element(option("Alexandrian Macedonian (335–319 BC)"))
      .toHaveAttribute("aria-selected", "true");
    await userEvent.click(option("No faction"));
    await userEvent.click(dialog().getByRole("button", { name: "Save", exact: true }));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied.map(({ type }) => type)).toEqual(["players.set"]);
    expect(store.getState()).not.toHaveProperty("players");
  });

  it("[faction.field#keys] Escape closes only the list", async () => {
    await show();
    await openFaction(0);

    await userEvent.keyboard("{Escape}");

    await expect.element(listbox()).not.toBeInTheDocument();
    await expect.element(dialog()).toBeVisible();
    await expect.element(factionField(0)).toHaveTextContent("No faction");
    expect(applied).toEqual([]);
  });

  it("[faction.field#keys] typing norman conquest and Enter sets the row", async () => {
    await show();
    await openFaction(0);

    await userEvent.keyboard("norman conquest");
    await expect
      .element(option("Norman Conquest (1066 AD)"))
      .toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Enter}");

    await expect.element(listbox()).not.toBeInTheDocument();
    await expect.element(dialog()).toBeVisible();
    await expect.element(factionField(0)).toHaveTextContent("Norman Conquest (1066 AD)");
    expect(applied).toEqual([]);
  });

  it("[faction.field#keys] the arrow keys move down the list and Enter picks", async () => {
    await show();
    await openFaction(1);

    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    await expect
      .element(factionField(1))
      .toHaveTextContent("Gilgamesh Era Sumerian (2799–2334 BC)");
  });

  it("[faction.field#choose] the wheel scrolls the list inside the modal dialog, to choose from by mouse", async () => {
    await show();
    await openFaction(0);
    const list = listbox().element();
    expect(list.scrollTop).toBe(0);

    await userEvent.wheel(listbox(), { delta: { y: 400 } });

    await expect.poll(() => list.scrollTop).toBeGreaterThan(0);
  });

  it("[faction.search#words] SUMERIAN, then lombard alfold, then sumerian norman", async () => {
    await show();
    await openFaction(0);

    await userEvent.type(searchBox(), "SUMERIAN");
    await expect
      .poll(optionNames)
      .toEqual([
        "Early Sumerian (3000–2800 BC)",
        "Gilgamesh Era Sumerian (2799–2334 BC)",
        "Great Revolt Sumerian (2250 BC)",
        expect.stringMatching(/^Sumerian Successor States \(/),
      ]);
    await expect
      .element(option("Early Sumerian (3000–2800 BC)"))
      .toHaveAttribute("aria-selected", "true");

    await userEvent.fill(searchBox(), "lombard alfold");
    await expect.poll(optionNames).toEqual([expect.stringMatching(/^Alföld Early Lombard \(/)]);

    await userEvent.fill(searchBox(), "sumerian norman");
    await expect.poll(optionNames).toEqual([]);
    await expect.element(page.getByText("No army list matches.", { exact: true })).toBeVisible();
  });

  it("[faction.search#words] spaces alone count as nothing typed and keep No faction", async () => {
    await show();
    await openFaction(0);

    await userEvent.type(searchBox(), "   ");

    await expect.poll(() => optionNames()[0]).toBe("No faction");
    expect(optionNames()).toHaveLength(657);
  });

  it("[faction.summary#notes] the first row shows the ratings with their notes, the second none", async () => {
    await show();
    await openFaction(0);
    await userEvent.type(searchBox(), "alexandrian macedonian");
    await userEvent.click(option("Alexandrian Macedonian (335–319 BC)"));

    await expect
      .poll(() => rowLines(0))
      .toEqual([
        "Invasion 4 (Under Alexander 335-328 BC); 2 (In Macedonia under Antipater 334-319 BC)",
        "Maneuver 2",
        "Home Arable",
      ]);
    expect(rowLines(1)).toEqual([]);
  });

  it("[faction.summary#homes] Kushite Egyptian's third line reads its homes with their notes", async () => {
    await show();
    await openFaction(0);
    await userEvent.type(searchBox(), "kushite");
    await userEvent.click(option("Kushite Egyptian (745–593 BC)"));

    await expect
      .poll(() => rowLines(0)[2])
      .toBe("Home Dry or Delta (728-662 BC); Dry (745-729 and 661-593 BC)");
  });
});
