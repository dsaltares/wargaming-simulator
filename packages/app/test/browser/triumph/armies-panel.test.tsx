import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { okState } from "@wargaming/core/test/fixtures.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { startNewGame } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import {
  counter,
  importSample,
  newTriumphGame,
  placeGeneral,
  sampleList,
} from "#test/fixtures/triumph-sample.ts";

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const panel = (name: string) => page.getByRole("complementary", { name, exact: true });
const armiesPanel = () => panel("Armies");
const part = (player: string) => armiesPanel().getByRole("region", { name: player, exact: true });
const card = () => page.getByRole("region", { name: "Deployment", exact: true });
const cardButton = (name: string) => card().getByRole("button", { name, exact: true });
const box = (locator: { element(): Element }) => locator.element().getBoundingClientRect();

const isOpen = (name: string) => panel(name).query() !== null;
const openPanels = () => ({
  dice: isOpen("Dice"),
  tokens: isOpen("Tokens"),
  armies: isOpen("Armies"),
});

/** The texts of a player's part, from top to bottom, headings and rows included. */
function partTexts(player: string): string[] {
  const element = part(player).element();
  return [...element.querySelectorAll("h3, h4, p, li > div > span")].map(
    (each) => each.textContent ?? "",
  );
}

function imported(...seats: (1 | 2)[]): GameState {
  return seats.reduce(
    (game, seat) =>
      okState(
        applyCommand(
          game,
          seat === 1 ? importSample() : armyImportCommand(2, sampleList(), counter("T")),
        ),
      ),
    newTriumphGame(),
  );
}

function atStep(game: GameState, step: Battle["step"]): GameState {
  return { ...game, battle: { advantage: "b", flankMarches: [], lateCamps: [], step } };
}

async function show(game: GameState): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} prefersReducedMotion={() => true} />);
  return store;
}

async function openArmies(): Promise<void> {
  await chooseToolbarItem(page, "Game", "Armies…");
  await expect.element(armiesPanel()).toBeVisible();
}

/** How far the part's top is below the panel's: 0 once the panel has scrolled to it. */
const offsetInPanel = (player: string) => box(part(player)).top - box(armiesPanel()).top;

describe('the "Armies" panel', () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[army.panel#swap] Armies… opens a 320 px panel left of Dice, and Tokens takes its place", async () => {
    await page.viewport(1280, 800);
    await show(newTriumphGame());
    await userEvent.click(toolbarButton("Dice"));
    await expect.element(panel("Dice")).toBeVisible();

    await openArmies();
    const armies = box(armiesPanel());
    expect({ width: armies.width, right: armies.right }).toEqual({
      width: 320,
      right: box(panel("Dice")).left,
    });

    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(panel("Tokens")).toBeVisible();
    await expect.poll(openPanels).toEqual({ dice: true, tokens: true, armies: false });
    expect(box(panel("Tokens")).right).toBe(box(panel("Dice")).left);
  });

  it("[army.panel#narrow] at 800 px Dice closes Armies, then Armies… closes Dice", async () => {
    await page.viewport(800, 800);
    await show(newTriumphGame());
    await openArmies();

    await userEvent.click(toolbarButton("Dice"));
    await expect.poll(openPanels).toEqual({ dice: true, tokens: false, armies: false });

    await openArmies();
    await expect.poll(openPanels).toEqual({ dice: false, tokens: false, armies: true });
  });

  it("closes with Close Armies, not with Escape, and narrowing the window with Dice open closes it", async () => {
    await show(newTriumphGame());
    await openArmies();
    await userEvent.keyboard("{Escape}");
    expect(isOpen("Armies")).toBe(true);

    await userEvent.click(armiesPanel().getByRole("button", { name: "Close Armies" }));
    await expect.poll(() => isOpen("Armies")).toBe(false);

    await openArmies();
    await userEvent.click(toolbarButton("Dice"));
    await page.viewport(959, 800);
    await expect.poll(openPanels).toEqual({ dice: true, tokens: false, armies: false });
  });

  it("[army.panel-army#imported] reads the sample list for Player 1, no army for Player 2, and the general once placed", async () => {
    const store = await show(imported(1));
    await openArmies();

    await expect.element(part("Player 1")).toBeVisible();
    expect(partTexts("Player 1").slice(0, 5)).toEqual([
      "Player 1",
      "Kish at dawn",
      "Battle cards: Deployment Dismounting, Fortified Camp, Sword-Fighting Cavalry, Shower Shooting",
      "On the table: 0 stands, 0 points",
      "Reserve: 12 stands, 42.5 points",
    ]);
    expect(partTexts("Player 1").join()).not.toMatch(/Set aside|Garrison/);
    expect(partTexts("Player 2")).toEqual(["Player 2", 'No army. Import a list in "Players…".']);

    expect(store.dispatch(placeGeneral(store.getState())).ok).toBe(true);

    await expect
      .element(part("Player 1").getByText("On the table: 1 stand, 5 points", { exact: true }))
      .toBeVisible();
    await expect
      .element(part("Player 1").getByRole("heading", { name: "Reserve: 11 stands, 37.5 points" }))
      .toBeVisible();
  });

  it("[army.panel-rows#sample] the reserve's rows, in order, and the lines below them", async () => {
    await show(imported(1));
    await openArmies();

    const reserve = part("Player 1").getByRole("region", {
      name: "Reserve: 12 stands, 42.5 points",
    });
    await expect.element(reserve).toBeVisible();
    const rows = [...reserve.element().querySelectorAll("li")].map((row) =>
      [...row.querySelectorAll("span, p")].map((each) => each.textContent),
    );
    expect(rows.map(([name, count]) => [name, count])).toEqual([
      ["Chariots, general", "1"],
      ["Chariots", "2"],
      ["Light Foot", "1"],
      ["Rabble", "1"],
      ["Raiders", "2"],
      ["Knights", "3"],
      ["Horde", "2"],
    ]);
    expect([rows[0]?.[2], rows[5]?.[2], rows[6]?.[2]]).toEqual([
      "Chariots with 2 crew · Battle line · 5 points each",
      "Noble knights · Half battle line · 3.5 points each",
      "Battle line · 2 points each",
    ]);
  });

  it("follows undo, redo, a loaded game and a renamed player", async () => {
    const store = await show(newTriumphGame());
    await openArmies();
    expect(store.dispatch(importSample()).ok).toBe(true);
    await expect.element(part("Player 1").getByText("Kish at dawn")).toBeVisible();

    store.undo();
    await expect.element(part("Player 1").getByText(/^No army/)).toBeVisible();
    store.redo();
    await expect.element(part("Player 1").getByText("Kish at dawn")).toBeVisible();

    store.replace(imported(1, 2));
    await expect.element(part("Player 2").getByText("Kish at dawn")).toBeVisible();

    const players = playersOf(store.getState());
    const renamed = players.map((player) =>
      player.seat === 1 ? { ...player, name: "Ann" } : player,
    );
    expect(store.dispatch({ type: "players.set", args: { players: renamed } }).ok).toBe(true);
    await expect.element(part("Ann")).toBeVisible();
    expect(part("Player 1").query()).toBeNull();
  });

  it("gives each part and section a heading, and scrolls inside itself with two whole armies in reserve", async () => {
    await show(imported(1, 2));
    await openArmies();

    const headings = [...armiesPanel().element().querySelectorAll("h2, h3, h4")].map(
      (each) => `${each.tagName} ${each.textContent}`,
    );
    expect(headings).toEqual([
      "H2 Armies",
      "H3 Player 1",
      "H4 Reserve: 12 stands, 42.5 points",
      "H3 Player 2",
      "H4 Reserve: 12 stands, 42.5 points",
    ]);
    const element = armiesPanel().element();
    expect(element.scrollHeight).toBeGreaterThan(element.clientHeight);
    expect(box(armiesPanel()).bottom).toBe(800);
    expect(document.documentElement.scrollHeight).toBe(800);
  });

  it("closes when a Generic game is shown and doesn't come back with the next Triumph! game", async () => {
    await show(newTriumphGame());
    await openArmies();

    await startNewGame(page, "Generic");
    await expect.poll(() => isOpen("Armies")).toBe(false);

    await startNewGame(page, "Triumph!");
    await expect.element(page.getByRole("region", { name: "Deployment" })).not.toBeInTheDocument();
    expect(isOpen("Armies")).toBe(false);
  });
});

describe('"Place troops…" on the "Deployment" card', () => {
  it("[army.card#open] opens the panel at Player 1's rows; at Player 2's step there is only Add troops…", async () => {
    await show(atStep(imported(1), "centre"));
    expect(isOpen("Armies")).toBe(false);
    const buttons = () =>
      [...card().element().querySelectorAll("button")].map((each) => each.textContent);
    expect(buttons().slice(0, 2)).toEqual(["Place troops…", "Add troops…"]);

    await userEvent.click(cardButton("Place troops…"));
    await expect.element(armiesPanel()).toBeVisible();
    await expect
      .element(part("Player 1").getByRole("region", { name: /^Reserve: / }))
      .toBeVisible();

    await userEvent.click(cardButton("Done"));
    await expect.element(cardButton("Add troops…")).toBeVisible();
    expect(cardButton("Place troops…").query()).toBeNull();
  });

  it("scrolls to the step's player, also when the panel is open already", async () => {
    await show(atStep(imported(1, 2), "centre"));
    await openArmies();
    const scrollToBottom = () => {
      const element = armiesPanel().element();
      element.scrollTop = element.scrollHeight;
    };
    scrollToBottom();
    await expect.poll(() => offsetInPanel("Player 1")).toBeLessThan(0);

    await userEvent.click(cardButton("Place troops…"));
    await expect.poll(() => offsetInPanel("Player 1")).toBe(0);

    scrollToBottom();
    await expect.poll(() => offsetInPanel("Player 1")).toBeLessThan(0);
    await userEvent.click(cardButton("Place troops…"));
    await expect.poll(() => offsetInPanel("Player 1")).toBe(0);
  });
});
