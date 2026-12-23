import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  menuLabels,
  openToolbarMenu,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const PLAYER_A = "Player A (far edge)";
const PLAYER_B = "Player B (near edge)";

const wizard = () => page.getByRole("dialog", { name: "Generate terrain" });
const button = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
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

function currentStep(): string | undefined {
  return wizard()
    .getByRole("listitem")
    .elements()
    .find((item) => item.getAttribute("aria-current") === "step")
    ?.textContent?.trim();
}

async function choose(field: ReturnType<typeof wizard>, label: string, option: string) {
  await userEvent.click(field.getByLabelText(label, { exact: true }));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(field.getByLabelText(label, { exact: true })).toHaveTextContent(option);
}

async function check(side: string, topography: string) {
  await userEvent.click(player(side).getByRole("checkbox", { name: topography, exact: true }));
}

describe('the "Generate terrain" wizard', () => {
  let store: AppStore;

  async function show(game: GameState, random = scripted()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
    await mountedCamera();
  }

  async function openWizard() {
    await chooseToolbarItem(page, "Game", "Table", "Generate terrain…");
    await expect.element(wizard()).toBeVisible();
  }

  /** Types Arable for Player A and Dry for Player B, rolls `topography` and goes on. */
  async function toAdvantage() {
    await check(PLAYER_A, "Arable");
    await check(PLAYER_B, "Dry");
    await userEvent.click(button("Roll"));
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("2. Tactical advantage");
  }

  it("[pack.table-menu#items] a Triumph! game's Table menu starts with Setup…, Generate terrain… and Terrain card…, all enabled", async () => {
    await show(newTriumphGame());

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(menuLabels(table).slice(0, 3)).toEqual(["Setup…", "Generate terrain…", "Terrain card…"]);
    for (const label of menuLabels(table).slice(0, 3)) {
      expect(isDisabled(menuItem(table, label))).toBe(false);
    }
  });

  it("[pack.table-menu#items] a Generic game's Table menu has no Generate terrain… or Terrain card…", async () => {
    await show(createNewGame());

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(menuLabels(table)).not.toContain("Generate terrain…");
    expect(menuLabels(table)).not.toContain("Terrain card…");
  });

  it("[pack.table-menu#size] on a 1200 × 640 mm table Generate terrain… and Terrain card… are disabled", async () => {
    const triumph = newTriumphGame();
    await show({ ...triumph, table: { ...triumph.table, width: 1200 } });

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(isDisabled(menuItem(table, "Generate terrain…"))).toBe(true);
    expect(isDisabled(menuItem(table, "Terrain card…"))).toBe(true);
  });

  it("[tgen.open#cancel] Cancel at Tactical advantage keeps the roll, adds no terrain, and the wizard opens afresh", async () => {
    await show(newTriumphGame(), scripted([1, 6]));
    await openWizard();
    expect(currentStep()).toBe("1. Topography");
    expect(
      wizard()
        .getByRole("listitem")
        .elements()
        .map((item) => item.textContent?.trim()),
    ).toEqual([
      "1. Topography",
      "2. Tactical advantage",
      "3. Terrain score",
      "4. Pieces",
      "5. Card",
    ]);
    await toAdvantage();

    await userEvent.click(button("Cancel"));
    await expect.element(wizard()).not.toBeInTheDocument();
    await openWizard();

    expect(store.getState().terrain).toEqual([]);
    expect(store.getState().rolls).toHaveLength(1);
    expect(currentStep()).toBe("1. Topography");
    await expect
      .element(player(PLAYER_A).getByLabelText("Invasion rating", { exact: true }))
      .toHaveTextContent("0");
    await expect
      .element(player(PLAYER_A).getByRole("checkbox", { name: "Arable", exact: true }))
      .not.toBeChecked();
    await expect.element(button("Roll")).toBeDisabled();
  });

  it("[tgen.open#cancel] Escape closes the wizard, and a press outside doesn't", async () => {
    await show(newTriumphGame());
    await openWizard();

    await userEvent.click(document.body, { position: { x: 5, y: 5 } });
    await expect.element(wizard()).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await expect.element(wizard()).not.toBeInTheDocument();
  });

  it("[tgen.armies#ready] Roll is disabled until Dry is chosen for Player B, and enabled after", async () => {
    await show(newTriumphGame());
    await openWizard();

    await expect.element(button("Roll")).toBeDisabled();
    await check(PLAYER_A, "Arable");
    await check(PLAYER_A, "Hilly");
    await expect.element(button("Roll")).toBeDisabled();
    await check(PLAYER_B, "Dry");
    await expect.element(button("Roll")).toBeEnabled();
    await expect.element(button("Next")).toBeDisabled();
  });

  it("[tgen.topography#lower] a tie at 5, then 6 and 5, and Next once Hilly is chosen; the fields are then fixed", async () => {
    await show(newTriumphGame(), scripted([2, 4], [3, 4]));
    await openWizard();
    await choose(player(PLAYER_A), "Invasion rating", "3");
    await check(PLAYER_A, "Steppe");
    await choose(player(PLAYER_B), "Invasion rating", "1");
    await check(PLAYER_B, "Arable");
    await check(PLAYER_B, "Hilly");

    await userEvent.click(button("Roll"));
    await expect.element(text("A tie. Roll again.")).toBeVisible();
    await expect.element(text("Player A rolled 2, for a score of 5.")).toBeVisible();
    await expect.element(text("Player B rolled 4, for a score of 5.")).toBeVisible();

    await userEvent.click(button("Roll"));
    await expect.element(text("Player A rolled 3, for a score of 6.")).toBeVisible();
    await expect.element(text("Player B rolled 4, for a score of 5.")).toBeVisible();
    await expect.element(button("Roll")).toBeDisabled();
    await expect.element(button("Next")).toBeDisabled();
    await expect
      .element(player(PLAYER_A).getByRole("checkbox", { name: "Steppe", exact: true }))
      .toBeDisabled();

    await choose(wizard(), "Battlefield", "Hilly");
    await expect.element(button("Next")).toBeEnabled();
    expect(store.getState().rolls).toHaveLength(2);
  });

  it("[tgen.advantage#clear] with maneuver ratings 3 and 1 and the dice 2 and 1, Player A has 3 and both may flank march", async () => {
    await show(newTriumphGame(), scripted([1, 6], [2, 1]));
    await openWizard();
    await choose(player(PLAYER_A), "Maneuver rating", "3");
    await choose(player(PLAYER_B), "Maneuver rating", "1");
    await toAdvantage();

    await userEvent.click(button("Roll"));

    await expect
      .element(text("Player A has the tactical advantage, with a score of 3."))
      .toBeVisible();
    await expect.element(text("Player A may make a flank march.")).toBeVisible();
    await expect.element(text("Player B may make a flank march.")).toBeVisible();
    await expect.element(button("Roll")).toBeDisabled();
    await expect.element(button("Next")).toBeEnabled();
  });

  it("[tgen.advantage#tie] with maneuver ratings 3 and 1, the dice 3 and 5, then 1 and 6, Player B has 0 and no flank march", async () => {
    await show(newTriumphGame(), scripted([1, 6], [3, 5], [1, 6]));
    await openWizard();
    await choose(player(PLAYER_A), "Maneuver rating", "3");
    await choose(player(PLAYER_B), "Maneuver rating", "1");
    await toAdvantage();

    await userEvent.click(button("Roll"));
    await expect.element(text("A tie. Roll again.")).toBeVisible();
    await expect.element(button("Next")).toBeDisabled();
    await userEvent.click(button("Roll"));

    await expect
      .element(text("Player B has the tactical advantage, with a score of 0."))
      .toBeVisible();
    expect(
      wizard()
        .getByText(/flank march/)
        .elements(),
    ).toEqual([]);
    expect(store.getState().rolls).toHaveLength(3);
  });

  it("[tgen.score#change] an arable battlefield, an advantage of 2 and the dice 1 and 2 offer 2 to 5, then 4 allows a coast", async () => {
    await show(newTriumphGame(), scripted([1, 6], [3, 1], [1, 2]));
    await openWizard();
    await toAdvantage();
    await userEvent.click(button("Roll"));
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("3. Terrain score");
    await expect.element(button("Next")).toBeDisabled();

    await userEvent.click(button("Roll"));

    const score = wizard().getByLabelText("Change the score", { exact: true });
    await expect.element(score).toHaveTextContent("3");
    await expect.element(text("2 terrain pieces, no coast")).toBeVisible();
    await userEvent.click(score);
    expect(
      page
        .getByRole("option")
        .elements()
        .map((option) => option.textContent?.trim()),
    ).toEqual(["2", "3", "4", "5"]);
    await userEvent.click(page.getByRole("option", { name: "4", exact: true }));
    await expect.element(text("2 terrain pieces, coast allowed")).toBeVisible();

    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("4. Pieces");
    await expect.element(button("Next")).toBeDisabled();
  });

  it("[tgen.open#cancel] fits a 1280 × 800 window", async () => {
    await show(newTriumphGame());
    await openWizard();

    const box = wizard().element().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  });
});
