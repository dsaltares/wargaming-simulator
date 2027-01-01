import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { Faction } from "@wargaming/core/triumph/army-lists.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { renderWizard } from "./wizard-helpers.tsx";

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
    store = createAppStore(game);
    await renderWizard(store, random);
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

  it("[tgen.save-factions#roll] Roll applies one players.set and then one dice.roll, and Player 1 has 1a", async () => {
    await openWizard(triumphGame(), scripted([1, 3], [1, 4]));
    await chooseFaction(PLAYER_A, "sumerian", "Early Sumerian (3000–2800 BC)");
    await check(PLAYER_B, "Dry");
    expect(store.getHistory().commands).toEqual([]);

    await userEvent.click(button("Roll"));
    await expect.element(text("A tie. Roll again.")).toBeVisible();
    await expect.element(factionField(PLAYER_A)).toBeDisabled();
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
