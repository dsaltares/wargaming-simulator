import type { GameState } from "@wargaming/core/model/game-state.ts";
import { type BattleCardCode, withArmy } from "@wargaming/core/triumph/army.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, mountedCamera } from "#test/browser/view-helpers.ts";

const card = () => page.getByRole("region", { name: "Deployment", exact: true });
const cardButton = (name: string) => card().getByRole("button", { name, exact: true });
const dialog = () => page.getByRole("dialog", { name: "Add unit" });
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

function battle(step: Battle["step"], more: Partial<Battle> = {}): Battle {
  return { advantage: "a", flankMarches: [], lateCamps: [], step, ...more };
}

function triumphGame(more: Partial<GameState> = {}): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  return { ...game, ...more };
}

async function show(game: GameState): Promise<AppStore> {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} prefersReducedMotion={() => true} />);
  await mountedCamera();
  return store;
}

const setBattle = (store: AppStore, value: Battle) =>
  store.dispatch({ type: "battle.set", args: { battle: value } });

async function choose(label: string, role: "option" | "menuitem", name: string) {
  await userEvent.click(field(label));
  await userEvent.click(page.getByRole(role, { name, exact: true }));
  await expect.element(field(label)).toHaveTextContent(name);
}

async function closeWith(button: "Add" | "Cancel") {
  await userEvent.click(dialogButton(button));
  await expect.element(dialog()).not.toBeInTheDocument();
}

describe('adding units from the "Deployment" card', () => {
  it("[battle.add#buttons] Add camp opens Player 2 and Camp, adds Player 2's camp or what is chosen instead, and keeps step 1; Add troops opens Player 1 and Archers; the focus goes back to the button", async () => {
    const store = await show(triumphGame({ battle: battle("first-camp") }));

    await userEvent.click(cardButton("Add camp…"));
    await expect.element(field("Player")).toHaveTextContent("Player 2");
    await expect.element(field("Troop type")).toHaveTextContent("Camp");
    await closeWith("Add");

    expect(store.getState().units.map(({ name, player }) => [name, player ?? 1])).toEqual([
      ["Camp", 2],
    ]);
    await expect.element(card().getByText("Step 1 of 6", { exact: true })).toBeVisible();
    await expect.element(cardButton("Add camp…")).toHaveFocus();
    expect(store.getState().battle?.step).toBe("first-camp");

    await userEvent.click(cardButton("Add camp…"));
    await choose("Player", "option", "Player 1");
    await choose("Troop type", "menuitem", "Spear");
    await userEvent.fill(field("Stands"), "2");
    await closeWith("Add");
    expect(store.getState().units.map(({ name, player }) => [name, player ?? 1])).toEqual([
      ["Camp", 2],
      ["Spear", 1],
      ["Spear 2", 1],
    ]);
    await expect.element(cardButton("Add camp…")).toHaveFocus();

    setBattle(store, battle("army"));
    await userEvent.click(cardButton("Add troops…"));
    await expect.element(field("Player")).toHaveTextContent("Player 1");
    await expect.element(field("Troop type")).toHaveTextContent("Archers");
    await closeWith("Cancel");
    await expect.element(cardButton("Add troops…")).toHaveFocus();
  });
});

describe("the camp of an imported list", () => {
  const withList = (game: GameState, seat: 1 | 2, cards: BattleCardCode[]) =>
    withArmy(game, { seat, list: { name: "A list", cards }, offTable: [] });

  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[battle.add#listed] Add camp opens Player 1 and Fortified Camp when Player 1's list has FC", async () => {
    const game = triumphGame({ battle: battle("first-camp", { advantage: "b" }) });
    await show(withList(game, 1, ["FC"]));

    await userEvent.click(cardButton("Add camp…"));
    await expect.element(field("Player")).toHaveTextContent("Player 1");
    await expect.element(field("Troop type")).toHaveTextContent("Fortified Camp");
  });

  it("[army.card-camp#lines] the card with the Standard Wagon's and the pack train's lines fits a 3D view 480 px wide", async () => {
    await page.viewport(480, 800);
    const game = triumphGame({ battle: battle("first-camp", { advantage: "b" }) });
    await show(withList(game, 1, ["PT", "SW"]));

    await expect.element(card().getByText(/Standard Wagon/)).toBeVisible();
    const view = canvasElement().getBoundingClientRect();
    const shown = card().element().getBoundingClientRect();
    expect(shown.right).toBeLessThanOrEqual(view.right);
    expect(shown.bottom).toBeLessThanOrEqual(view.bottom);
    for (const name of ["Add camp…", "Done", "Pack train: place it later", "End setup"]) {
      await expect.element(cardButton(name)).toBeVisible();
    }
  });
});
