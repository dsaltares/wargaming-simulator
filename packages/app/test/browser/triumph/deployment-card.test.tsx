import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { createInNewGameDialog } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { canvasElement, mountedCamera } from "#test/browser/view-helpers.ts";

const card = () => page.getByRole("region", { name: "Deployment", exact: true });
const cardButton = (name: string) => card().getByRole("button", { name, exact: true });
const cardText = (text: string) => card().getByText(text, { exact: true });
const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

const hasCard = () => card().query() !== null;

function battle(step: Battle["step"], more: Partial<Battle> = {}): Battle {
  return { advantage: "b", flankMarches: [], lateCamps: [], step, ...more };
}

function triumphGame(more: Partial<GameState> = {}): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  return { ...game, ...more };
}

/** A Triumph! game with the Generic sandbox's units on it, one of them selected. */
function triumphGameWithUnits(step: Battle["step"]): GameState {
  const { stands, units } = createNewGame();
  return triumphGame({ stands, units, battle: battle(step) });
}

const battleSets = (store: AppStore): Command[] =>
  store
    .getHistory()
    .commands.slice(0, store.getHistory().step)
    .filter(({ type }) => type === "battle.set");

async function show(game: GameState) {
  await resetTheme();
  const store = createAppStore(game);
  const camera = createCameraStore();
  const unitId = game.units[0]?.id;
  const selection = createSelectionStore(
    unitId === undefined ? undefined : { kind: "units", ids: [unitId] },
  );
  await render(
    <App store={store} camera={camera} selection={selection} prefersReducedMotion={() => true} />,
  );
  await mountedCamera();
  return { store, camera, selection };
}

describe('the "Deployment" card', () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[battle.card#done] a done deployment, no battle, and another table show no card", async () => {
    const { store } = await show(triumphGame({ battle: battle("done") }));
    expect(hasCard()).toBe(false);

    store.replace(triumphGame());
    expect(hasCard()).toBe(false);

    const wide = triumphGame({ battle: battle("centre") });
    const resized = { ...wide, table: { ...wide.table, width: 1200 } };
    store.replace(resized);
    expect(hasCard()).toBe(false);
  });

  it("[battle.text#steps] the card reads the step, the heading and the text", async () => {
    await show(triumphGame({ battle: battle("centre", { flankMarches: ["a"] }) }));

    await expect.element(cardText("Step 3 of 6")).toBeVisible();
    await expect
      .element(card().getByRole("heading", { name: "Player 1: centre troops" }))
      .toBeVisible();
    await expect
      .element(
        cardText(
          "You may hold back up to 16 points of troops for a flank march, but none of your centre troops. Don't add them yet.",
        ),
      )
      .toBeVisible();
    expect(card().element().getBoundingClientRect().width).toBeLessThanOrEqual(320);
  });

  it("[battle.advance#through] Done five times and then Finish", async () => {
    const { store } = await show(triumphGame({ battle: battle("first-camp") }));
    await expect.element(cardText("Step 1 of 6")).toBeVisible();

    for (const step of [2, 3, 4, 5, 6]) {
      await userEvent.click(cardButton("Done"));
      await expect.element(cardText(`Step ${step} of 6`)).toBeVisible();
    }
    expect(cardButton("Done").query()).toBeNull();
    expect(cardButton("End setup").query()).toBeNull();
    await userEvent.click(cardButton("Finish"));

    await expect.poll(hasCard).toBe(false);
    const sets = battleSets(store);
    expect(sets).toHaveLength(6);
    expect(sets.at(-1)).toEqual({ type: "battle.set", args: { battle: battle("done") } });
    expect(store.getHistory().commands).toHaveLength(6);

    await userEvent.click(toolbarButton("Undo"));
    await expect.element(cardText("Step 6 of 6")).toBeVisible();
  });

  it("[battle.advance#through] the buttons change neither the selection, the camera nor the stands", async () => {
    const game = triumphGameWithUnits("first-camp");
    const { store, camera, selection } = await show(game);
    const before = { camera: camera.getParams(), selection: selection.getSelection() };

    await userEvent.click(cardButton("Done"));
    await userEvent.click(cardButton("Pack train: place it later"));
    await userEvent.click(cardButton("End setup"));

    await expect.poll(hasCard).toBe(false);
    expect(camera.getParams()).toEqual(before.camera);
    expect(selection.getSelection()).toEqual(before.selection);
    expect(store.getState().stands).toEqual(game.stands);
    expect(store.getState().units).toEqual(game.units);
  });

  it("[battle.advance#end] End setup applies one battle.set with the step done", async () => {
    const { store } = await show(triumphGame({ battle: battle("second-camp") }));

    await userEvent.click(cardButton("End setup"));

    await expect.poll(hasCard).toBe(false);
    expect(store.getHistory().commands).toEqual([
      { type: "battle.set", args: { battle: battle("done") } },
    ]);
  });

  it("[battle.late-camp#first] the far player's pack train comes after the rest", async () => {
    const { store } = await show(triumphGame({ battle: battle("first-camp") }));

    await userEvent.click(cardButton("Pack train: place it later"));

    expect(store.getState().battle?.lateCamps).toEqual(["a"]);
    await expect.element(cardText("Step 1 of 6")).toBeVisible();
    await expect.element(card().getByRole("heading", { name: "Player 2: camp" })).toBeVisible();
    for (const step of [2, 3, 4, 5]) {
      await userEvent.click(cardButton("Done"));
      await expect.element(cardText(`Step ${step} of 6`)).toBeVisible();
    }
    await expect.element(card().getByRole("heading", { name: "Player 1: camp" })).toBeVisible();
    await expect
      .element(
        cardText("Place your camp in open terrain, touching the far edge anywhere along it."),
      )
      .toBeVisible();
    expect(cardButton("Pack train: place it later").query()).toBeNull();
  });

  it("[battle.card#follows] the card follows redo, a renamed player, a resized table and New game", async () => {
    const { store } = await show(triumphGame({ battle: battle("centre") }));
    await expect
      .element(card().getByRole("heading", { name: "Player 1: centre troops" }))
      .toBeVisible();

    store.dispatch({
      type: "players.set",
      args: {
        players: [
          { seat: 1, name: "Ann", colour: "red" },
          { seat: 2, name: "Player 2", colour: "blue" },
        ],
      },
    });
    await expect.element(card().getByRole("heading", { name: "Ann: centre troops" })).toBeVisible();

    store.dispatch({ type: "table.setup", args: { width: 1200, depth: 640 } });
    await expect.poll(hasCard).toBe(false);
    await userEvent.click(toolbarButton("Undo"));
    await expect.element(card()).toBeVisible();
    await userEvent.click(toolbarButton("Redo"));
    await expect.poll(hasCard).toBe(false);
    await userEvent.click(toolbarButton("Undo"));
    await expect.element(card()).toBeVisible();

    await chooseToolbarItem(page, "Game", "New game");
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await createInNewGameDialog("Triumph!");
    await expect.poll(hasCard).toBe(false);
  });

  it("[battle.card#follows] the canvas keeps its size, and an open panel covers the card at 480 px", async () => {
    await page.viewport(480, 800);
    const { store } = await show(triumphGame());
    const without = canvasElement().getBoundingClientRect();
    store.dispatch({ type: "battle.set", args: { battle: battle("centre") } });
    await expect.element(card()).toBeVisible();
    const withCard = canvasElement().getBoundingClientRect();
    expect([withCard.width, withCard.height]).toEqual([without.width, without.height]);

    await userEvent.click(toolbarButton("Dice"));
    const panel = page.getByRole("complementary", { name: "Dice" });
    await expect.element(panel).toBeVisible();
    const { left, top } = card().element().getBoundingClientRect();
    const covering = document.elementFromPoint(
      panel.element().getBoundingClientRect().left + 10,
      top + 10,
    );
    expect(panel.element().contains(covering)).toBe(true);
    expect(left).toBeLessThan(panel.element().getBoundingClientRect().left);
  });

  it("[battle.advance#through] every button can be reached and used with the keyboard", async () => {
    const { store, camera } = await show(triumphGame({ battle: battle("first-camp") }));
    const before = camera.getParams();
    cardButton("Done").element().focus();

    await userEvent.keyboard("{Enter}");
    await expect.element(cardText("Step 2 of 6")).toBeVisible();
    await expect.element(cardButton("Done")).toHaveFocus();
    await userEvent.keyboard("{Tab}");
    await expect.element(cardButton("Pack train: place it later")).toHaveFocus();
    await userEvent.keyboard("{Tab}");
    await expect.element(cardButton("End setup")).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await expect.poll(hasCard).toBe(false);
    expect(store.getState().battle?.step).toBe("done");
    expect(camera.getParams()).toEqual(before);
  });
});
