import { encodeGameFile } from "@wargaming/core/game-file.ts";
import { startHistory } from "@wargaming/core/history.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { startNewGame } from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";

const KINDS = ["D6", "D3", "Artillery", "Scatter"];

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const panel = () => page.getByRole("complementary", { name: "Dice" });
const panelButton = (name: string) => panel().getByRole("button", { name, exact: true });

const triumphGame = () => newGameFor(PACKS.triumph, nanoid);

function filesPicking(game: GameState): GameFiles {
  return {
    download: () => undefined,
    pick: () => Promise.resolve({ name: "triumph.json", text: encodeGameFile(startHistory(game)) }),
    now: () => new Date(2026, 11, 22, 9, 0),
  };
}

async function show(game: GameState, files?: GameFiles): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} random={() => 2} platform="Windows" files={files} />);
  await userEvent.click(toolbarButton("Dice"));
  await expect.element(panel()).toBeVisible();
  return store;
}

/** The kinds whose "Fewer" and "More" buttons the panel has. */
function kindsOffered(): string[] {
  return KINDS.filter(
    (kind) =>
      panelButton(`Fewer ${kind}`).query() !== null && panelButton(`More ${kind}`).query() !== null,
  );
}

/** Sets the controls to 2 D6 and 1 Scatter with target 5+. */
async function setTwoD6AndScatterAt5(): Promise<void> {
  await userEvent.click(panelButton("More D6"));
  await userEvent.click(panelButton("More Scatter"));
  await userEvent.click(panel().getByRole("radio", { name: "5+" }));
}

async function rollAndExpectOneD6(store: AppStore): Promise<void> {
  await userEvent.click(panelButton("Roll"));
  expect(store.getHistory().commands).toEqual([
    { type: "dice.roll", args: { dice: [{ kind: "d6", face: 3 }], target: null, seed: 2 } },
  ]);
}

describe("the dice a pack offers", () => {
  it("[pack.dice#d6] a Triumph! game's Dice panel has only Fewer D6 and More D6", async () => {
    await show(triumphGame());
    await expect.element(panelButton("More D6")).toBeVisible();
    expect(kindsOffered()).toEqual(["D6"]);
    for (const kind of ["D3", "Artillery", "Scatter"]) {
      expect(panelButton(`Fewer ${kind}`).query()).toBeNull();
      expect(panelButton(`More ${kind}`).query()).toBeNull();
    }
  });

  it("[pack.dice#d6] a Generic game's Dice panel offers all four kinds", async () => {
    await show(createNewGame());
    await expect.element(panelButton("More D6")).toBeVisible();
    expect(kindsOffered()).toEqual(KINDS);
  });

  it("[pack.dice#reset] after a new Triumph! game, Roll rolls one D6 without a target", async () => {
    const store = await show(createNewGame());
    await setTwoD6AndScatterAt5();

    await startNewGame(page, "Triumph!");
    await expect.element(panel()).toBeVisible();
    expect(kindsOffered()).toEqual(["D6"]);
    await expect.element(panel().getByRole("radio", { name: "None" })).toBeChecked();

    await rollAndExpectOneD6(store);
  });

  it("[pack.dice#reset] after loading a Triumph! game, Roll rolls one D6 without a target", async () => {
    const store = await show(createNewGame(), filesPicking(triumphGame()));
    await setTwoD6AndScatterAt5();

    await chooseToolbarItem(page, "Game", "Load game…");
    await expect.poll(() => store.getState().game).toBe("triumph");

    await rollAndExpectOneD6(store);
  });

  it("[pack.dice#reset] a new game of the same pack keeps the counts and target", async () => {
    const store = await show(createNewGame());
    await setTwoD6AndScatterAt5();

    await startNewGame(page, "Generic");
    await userEvent.click(panelButton("Roll"));

    const [roll] = store.getHistory().commands;
    expect(roll).toMatchObject({ type: "dice.roll", args: { target: 5 } });
    expect(roll?.type === "dice.roll" && roll.args.dice.map(({ kind }) => kind)).toEqual([
      "d6",
      "d6",
      "scatter",
    ]);
  });
});
