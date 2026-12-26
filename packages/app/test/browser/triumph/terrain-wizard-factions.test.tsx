import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const PLAYER_A = "Player 1 (far edge)";
const PLAYER_B = "Player 2 (near edge)";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const button = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
const field = (side: string, label: string) => player(side).getByLabelText(label, { exact: true });
const factionField = (side: string) => player(side).getByRole("combobox", { name: "Faction" });
const text = (line: string) => wizard().getByText(line, { exact: true });
const option = (name: string) => page.getByRole("option", { name, exact: true });

function optionNames(): (string | undefined)[] {
  return page
    .getByRole("option")
    .elements()
    .map((each) => each.textContent?.trim());
}

/** A new Triumph! game whose two players have these factions. */
function triumphGame(a?: Faction, b?: Faction): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  const players: Player[] = [
    { seat: 1, name: "Player 1", colour: "red", ...(a === undefined ? {} : { faction: a }) },
    { seat: 2, name: "Player 2", colour: "blue", ...(b === undefined ? {} : { faction: b }) },
  ];
  return a === undefined && b === undefined ? game : { ...game, players };
}

/** A random source whose draws give the faces in order, each roll followed by its seed. */
function scripted(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  return () => queue.shift() ?? 0;
}

async function choose(side: string, label: string, entry: string) {
  await userEvent.click(field(side, label));
  await userEvent.click(option(entry));
  await expect.element(field(side, label)).toHaveTextContent(entry);
}

async function chooseFaction(side: string, search: string, list: string) {
  await userEvent.click(factionField(side));
  await userEvent.type(page.getByRole("combobox", { name: "Search army lists" }), search);
  await userEvent.click(option(list));
  await expect.element(factionField(side)).toHaveTextContent(list);
}

async function check(side: string, topography: string) {
  await userEvent.click(player(side).getByRole("checkbox", { name: topography, exact: true }));
}

describe('the factions in the "Set up battle" wizard', () => {
  let store: AppStore;

  async function openWizard(game: GameState, random = scripted()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
    await mountedCamera();
    await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
    await expect.element(wizard()).toBeVisible();
  }

  it("[tgen.faction#several] 73c shows Maneuver 2 and Home Arable, not editable, and Invasion reads Choose… with its two ratings", async () => {
    await openWizard(triumphGame("73c"));
    await expect
      .element(factionField(PLAYER_A))
      .toHaveTextContent("Alexandrian Macedonian (335–319 BC)");
    await check(PLAYER_B, "Dry");

    await expect.element(field(PLAYER_A, "Maneuver rating")).toHaveTextContent("2");
    await expect.element(field(PLAYER_A, "Home topography")).toHaveTextContent("Arable");
    for (const label of ["Maneuver rating", "Home topography"]) {
      expect(field(PLAYER_A, label).element().tagName).toBe("OUTPUT");
    }
    await expect.element(field(PLAYER_A, "Invasion rating")).toHaveTextContent("Choose…");
    await expect.element(button("Roll")).toBeDisabled();

    await userEvent.click(field(PLAYER_A, "Invasion rating"));
    expect(optionNames()).toEqual([
      "4 (Under Alexander 335-328 BC)",
      "2 (In Macedonia under Antipater 334-319 BC)",
    ]);
    await userEvent.click(option("4 (Under Alexander 335-328 BC)"));
    await expect.element(button("Roll")).toBeEnabled();
  });

  it("[tgen.faction#rolls] Antipater's rating 2 against 0 with the dice 1 and 4 scores 3 and 4, and the battlefield is Arable", async () => {
    await openWizard(triumphGame("73c"), scripted([1, 4]));
    await choose(PLAYER_A, "Invasion rating", "2 (In Macedonia under Antipater 334-319 BC)");
    await check(PLAYER_B, "Dry");

    await userEvent.click(button("Roll"));

    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();
    await expect.element(text("Player 2 rolled 4, for a score of 4.")).toBeVisible();
    await expect.element(text("The battlefield is Arable.")).toBeVisible();
    await expect.element(button("Next")).toBeEnabled();
    await expect.element(factionField(PLAYER_A)).toBeDisabled();
    await expect.element(field(PLAYER_A, "Invasion rating")).toBeDisabled();
  });

  it("[tgen.faction#homes] 44b's home Dry or Delta, invaded, asks for the battlefield from Dry and Delta", async () => {
    await openWizard(triumphGame("44b"), scripted([1, 6]));
    await expect.element(field(PLAYER_A, "Home topography")).toHaveTextContent("Choose…");
    await choose(PLAYER_A, "Home topography", "Dry or Delta (728-662 BC)");
    await check(PLAYER_B, "Arable");

    await userEvent.click(button("Roll"));

    await expect.element(text("The battle is in Player 1's homeland.")).toBeVisible();
    await userEvent.click(wizard().getByLabelText("Battlefield", { exact: true }));
    expect(optionNames()).toEqual(["Dry", "Delta"]);
  });

  it("[tgen.faction#change] Early Sumerian shows 2, 2 and Delta", async () => {
    await openWizard(triumphGame());
    await choose(PLAYER_A, "Invasion rating", "3");

    await chooseFaction(PLAYER_A, "sumerian", "Early Sumerian (3000–2800 BC)");

    await expect.element(field(PLAYER_A, "Invasion rating")).toHaveTextContent("2");
    await expect.element(field(PLAYER_A, "Maneuver rating")).toHaveTextContent("2");
    await expect.element(field(PLAYER_A, "Home topography")).toHaveTextContent("Delta");
  });

  it("[tgen.faction#change] after Early Sumerian, No faction gives back 0, 0 and no topography", async () => {
    await openWizard(triumphGame());
    await chooseFaction(PLAYER_A, "sumerian", "Early Sumerian (3000–2800 BC)");
    await expect.element(field(PLAYER_A, "Home topography")).toHaveTextContent("Delta");

    await userEvent.click(factionField(PLAYER_A));
    await userEvent.click(option("No faction"));

    await expect.element(field(PLAYER_A, "Invasion rating")).toHaveTextContent("0");
    await expect.element(field(PLAYER_A, "Maneuver rating")).toHaveTextContent("0");
    for (const box of player(PLAYER_A).getByRole("checkbox").elements()) {
      expect(box.getAttribute("aria-checked")).toBe("false");
    }
  });

  it("[tgen.save-factions#roll] Roll applies one players.set and then one dice.roll, and Player 1 has 1a", async () => {
    await openWizard(triumphGame(), scripted([1, 3], [1, 4]));
    await chooseFaction(PLAYER_A, "sumerian", "Early Sumerian (3000–2800 BC)");
    await check(PLAYER_B, "Dry");

    await userEvent.click(button("Roll"));
    await expect.element(text("A tie. Roll again.")).toBeVisible();
    await userEvent.click(button("Roll"));
    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();

    const types = store.getHistory().commands.map((command) => command.type);
    expect(types).toEqual(["players.set", "dice.roll", "dice.roll"]);
    expect(playersOf(store.getState())[0]?.faction).toBe("1a");
    expect(playersOf(store.getState())[1]).not.toHaveProperty("faction");

    for (const _ of types) {
      store.undo();
    }
    expect(store.getState().players).toBeUndefined();
  });

  it("[tgen.save-factions#roll] Cancel instead of Roll applies no command", async () => {
    await openWizard(triumphGame("73c"));
    await chooseFaction(PLAYER_A, "sumerian", "Early Sumerian (3000–2800 BC)");
    await check(PLAYER_B, "Dry");

    await userEvent.click(button("Cancel"));

    await expect.element(wizard()).not.toBeInTheDocument();
    expect(store.getHistory().commands).toEqual([]);
    expect(playersOf(store.getState())[0]?.faction).toBe("73c");
  });

  it("[tgen.save-factions#roll] Roll with the factions as they were applies only the dice.roll", async () => {
    await openWizard(triumphGame("1a"), scripted([1, 4]));
    await check(PLAYER_B, "Dry");

    await userEvent.click(button("Roll"));

    await expect.element(text("Player 1 rolled 1, for a score of 3.")).toBeVisible();
    expect(store.getHistory().commands.map((command) => command.type)).toEqual(["dice.roll"]);
  });

  it("[tgen.armies#ready] each player's Faction and fields are in a group named for them", async () => {
    await openWizard(triumphGame("263a", "104a"));

    for (const side of [PLAYER_A, PLAYER_B]) {
      await expect.element(factionField(side)).toBeVisible();
      await expect.element(field(side, "Maneuver rating")).toBeVisible();
    }
    await expect.element(factionField(PLAYER_A)).toHaveTextContent("Early Crusader (1096–1128 AD)");
    await expect
      .element(factionField(PLAYER_B))
      .toHaveTextContent("Classical Indian (500 BC – 320 AD)");
  });

  it("[tgen.armies#ready] two lists of several entries with long notes fit 1280 × 800, and Roll waits for every Choose…", async () => {
    await openWizard(triumphGame("263a", "104a"));
    const longest = "3 (In desperate straits under Bohemund of Taranto 1098-1099 AD)";

    await choose(PLAYER_A, "Invasion rating", "4 (1096 to 1098 AD)");
    await choose(PLAYER_A, "Maneuver rating", longest);
    await choose(PLAYER_B, "Maneuver rating", "2 (Maurya Empire 321-180 BC)");
    await expect.element(button("Roll")).toBeDisabled();
    await choose(
      PLAYER_B,
      "Home topography",
      "Forest (Western Ghat or Bay of Bengal Coastal states)",
    );
    await expect.element(button("Roll")).toBeEnabled();

    const dialog = wizard().element().getBoundingClientRect();
    expect(dialog.top).toBeGreaterThanOrEqual(0);
    expect(dialog.bottom).toBeLessThanOrEqual(800);
    expect(dialog.right).toBeLessThanOrEqual(1280);
    const trigger = field(PLAYER_A, "Maneuver rating").element().getBoundingClientRect();
    const group = player(PLAYER_A).element().getBoundingClientRect();
    expect(trigger.right).toBeLessThanOrEqual(group.right);
    await expect.element(button("Cancel")).toBeInViewport();
  });
});
