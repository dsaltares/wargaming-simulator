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

const PLAYER_A = "Player 1 (far edge)";
const PLAYER_B = "Player 2 (near edge)";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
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

/** Like `scripted`, then any other draw counts up, so "Pick for me" varies. */
function scriptedThenCounting(...faces: [number, number][]): () => number {
  const script = scripted(...faces);
  let left = faces.length * 3;
  let count = 0;
  return () => (left-- > 0 ? script() : (count++ * 2654435761) % 2 ** 32);
}

const pieceTypes = () => wizard().getByLabelText(/^Piece \d+ type$/);
const pieceShapes = () => wizard().getByLabelText(/^Piece \d+ shape$/);
const waterBox = (name: string) => wizard().getByRole("checkbox", { name, exact: true });

function optionNames(): (string | undefined)[] {
  return page
    .getByRole("option")
    .elements()
    .map((option) => option.textContent?.trim());
}

function disabledOptions(): (string | undefined)[] {
  return page
    .getByRole("option")
    .elements()
    .filter((option) => option.getAttribute("aria-disabled") === "true")
    .map((option) => option.textContent?.trim());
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

describe('the "Set up battle" wizard', () => {
  let store: AppStore;

  async function show(game: GameState, random = scripted()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} random={random} prefersReducedMotion={() => true} />);
    await mountedCamera();
  }

  async function openWizard() {
    await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
    await expect.element(wizard()).toBeVisible();
  }

  /** Types Arable for Player 1 and Dry for Player 2, rolls `topography` and goes on. */
  async function toAdvantage() {
    await check(PLAYER_A, "Arable");
    await check(PLAYER_B, "Dry");
    await userEvent.click(button("Roll"));
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("2. Tactical advantage");
  }

  /** Rolls through to "Pieces" on `topography`, the terrain score rolled as given. */
  async function toPieces(topography: string, score: [number, number]) {
    await show(newTriumphGame(), scriptedThenCounting([1, 6], [2, 1], score));
    await openWizard();
    await check(PLAYER_A, topography);
    await check(PLAYER_B, "Dry");
    for (const step of ["2. Tactical advantage", "3. Terrain score", "4. Pieces"]) {
      await userEvent.click(button("Roll"));
      await userEvent.click(button("Next"));
      await expect.poll(currentStep).toBe(step);
    }
  }

  it("[pack.table-menu#items] a Triumph! game's Table menu starts with Setup…, Set up battle… and Terrain card…, all enabled", async () => {
    await show(newTriumphGame());

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(menuLabels(table).slice(0, 3)).toEqual(["Setup…", "Set up battle…", "Terrain card…"]);
    for (const label of menuLabels(table).slice(0, 3)) {
      expect(isDisabled(menuItem(table, label))).toBe(false);
    }
  });

  it("[pack.table-menu#items] a Generic game's Table menu has no Set up battle… or Terrain card…", async () => {
    await show(createNewGame());

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(menuLabels(table)).not.toContain("Set up battle…");
    expect(menuLabels(table)).not.toContain("Terrain card…");
  });

  it("[pack.table-menu#size] on a 1200 × 640 mm table Set up battle… and Terrain card… are disabled", async () => {
    const triumph = newTriumphGame();
    await show({ ...triumph, table: { ...triumph.table, width: 1200 } });

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(isDisabled(menuItem(table, "Set up battle…"))).toBe(true);
    expect(isDisabled(menuItem(table, "Terrain card…"))).toBe(true);
  });

  it("[tgen.open#cancel] Cancel at Tactical advantage keeps the roll as the only command applied, and the wizard opens afresh", async () => {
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
    expect(store.getHistory().commands.map((command) => command.type)).toEqual(["dice.roll"]);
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

  it("[tgen.armies#ready] Roll is disabled until Dry is chosen for Player 2, and enabled after", async () => {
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
    await expect.element(text("Player 1 rolled 2, for a score of 5.")).toBeVisible();
    await expect.element(text("Player 2 rolled 4, for a score of 5.")).toBeVisible();

    await userEvent.click(button("Roll"));
    await expect.element(text("Player 1 rolled 3, for a score of 6.")).toBeVisible();
    await expect.element(text("Player 2 rolled 4, for a score of 5.")).toBeVisible();
    await expect.element(button("Roll")).toBeDisabled();
    await expect.element(button("Next")).toBeDisabled();
    await expect
      .element(player(PLAYER_A).getByRole("checkbox", { name: "Steppe", exact: true }))
      .toBeDisabled();

    await choose(wizard(), "Battlefield", "Hilly");
    await expect.element(button("Next")).toBeEnabled();
    expect(store.getState().rolls).toHaveLength(2);
  });

  it("[tgen.advantage#clear] with maneuver ratings 3 and 1 and the dice 2 and 1, Player 1 has 3 and both may flank march", async () => {
    await show(newTriumphGame(), scripted([1, 6], [2, 1]));
    await openWizard();
    await choose(player(PLAYER_A), "Maneuver rating", "3");
    await choose(player(PLAYER_B), "Maneuver rating", "1");
    await toAdvantage();

    await userEvent.click(button("Roll"));

    await expect
      .element(text("Player 1 has the tactical advantage, with a score of 3."))
      .toBeVisible();
    await expect.element(text("Player 1 may make a flank march.")).toBeVisible();
    await expect.element(text("Player 2 may make a flank march.")).toBeVisible();
    await expect.element(button("Roll")).toBeDisabled();
    await expect.element(button("Next")).toBeEnabled();
  });

  it("[tgen.advantage#tie] with maneuver ratings 3 and 1, the dice 3 and 5, then 1 and 6, Player 2 has 0 and no flank march", async () => {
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
      .element(text("Player 2 has the tactical advantage, with a score of 0."))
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

  it("[tgen.water#either] on Marsh at 7, Stream leaves 4 pieces and disables Coast; Coast leaves 5 and disables Stream", async () => {
    await toPieces("Marsh", [3, 4]);
    expect(pieceTypes().elements()).toHaveLength(5);

    await userEvent.click(waterBox("Stream"));
    await expect.poll(() => pieceTypes().elements().length).toBe(4);
    await expect.element(waterBox("Coast")).toBeDisabled();

    await userEvent.click(waterBox("Stream"));
    await userEvent.click(waterBox("Coast"));
    await expect.element(waterBox("Coast")).toBeChecked();
    expect(pieceTypes().elements()).toHaveLength(5);
    await expect.element(waterBox("Stream")).toBeDisabled();
  });

  it("[tgen.water#delta] on Delta at 5, Coast is checked and disabled, Stream disabled, and there are 3 pieces", async () => {
    await toPieces("Delta", [2, 3]);

    await expect.element(waterBox("Coast")).toBeChecked();
    await expect.element(waterBox("Coast")).toBeDisabled();
    await expect.element(waterBox("Stream")).toBeDisabled();
    expect(pieceTypes().elements()).toHaveLength(3);
    await expect
      .element(wizard().getByLabelText("Piece 1 type", { exact: true }))
      .toHaveTextContent("Marsh");
  });

  it("[tgen.pieces#limits] on Arable with 5 pieces, only piece 1 can be Village, one Gentle hill, Large 0 to 2, and Shapes for 1 and 5", async () => {
    await toPieces("Arable", [5, 5]);
    await expect
      .element(wizard().getByLabelText("Piece 1 type", { exact: true }))
      .toHaveTextContent("Village");

    await userEvent.click(wizard().getByLabelText("Piece 2 type", { exact: true }));
    expect(optionNames()).toEqual([
      "Village",
      "Steep hill",
      "Gentle hill",
      "Woods",
      "Wooded hill",
      "Rough",
      "Ploughed field",
    ]);
    expect(disabledOptions()).toEqual(["Village"]);
    await userEvent.click(page.getByRole("option", { name: "Gentle hill", exact: true }));

    await userEvent.click(wizard().getByLabelText("Piece 3 type", { exact: true }));
    expect(disabledOptions()).toEqual(["Village", "Gentle hill"]);
    await userEvent.keyboard("{Escape}");

    await userEvent.click(wizard().getByLabelText("Large pieces", { exact: true }));
    expect(optionNames()).toEqual(["0", "1", "2"]);
    await userEvent.keyboard("{Escape}");
    expect(
      pieceShapes()
        .elements()
        .map((shape) => shape.getAttribute("aria-label")),
    ).toEqual(["Piece 1 shape", "Piece 5 shape"]);
  });

  it("[tgen.pieces#complete] on Forest with 3 pieces, Marsh, Marsh and Wooded hill ask for Woods; Woods enables Next, which leads to Card", async () => {
    await toPieces("Forest", [1, 2]);
    await choose(wizard(), "Piece 1 type", "Marsh");
    await choose(wizard(), "Piece 2 type", "Marsh");
    await choose(wizard(), "Piece 3 type", "Wooded hill");

    await expect.element(text("At least one piece must be Woods.")).toBeVisible();
    await expect.element(button("Next")).toBeDisabled();

    await choose(wizard(), "Piece 3 type", "Woods");
    await expect.element(button("Next")).toBeEnabled();
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("5. Card");
    await expect.element(button("Place terrain")).toBeDisabled();
  });

  it("[tgen.pick#legal] Pick for me fills the step in and enables Next, again and again, applies no command, and can be changed after", async () => {
    await toPieces("Arable", [5, 5]);
    await expect.element(button("Next")).toBeDisabled();

    for (let i = 0; i < 3; i++) {
      await userEvent.click(button("Pick for me"));
      await expect.element(button("Next")).toBeEnabled();
      for (const type of pieceTypes().elements()) {
        expect(type.textContent).not.toBe("Choose a type");
      }
    }
    expect(store.getState().rolls).toHaveLength(3);
    expect(store.getState().terrain).toEqual([]);

    await choose(wizard(), "Large pieces", "1");
    await expect.element(button("Next")).toBeEnabled();
  });

  it("[tgen.pieces#limits] with six pieces, two with a Shape, the step fits 1280 × 800 with its buttons visible", async () => {
    await toPieces("Forest", [5, 5]);
    expect(pieceTypes().elements()).toHaveLength(6);
    expect(pieceShapes().elements()).toHaveLength(2);

    const box = wizard().element().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
    for (const name of ["Cancel", "Next"]) {
      const at = button(name).element().getBoundingClientRect();
      expect(at.top).toBeGreaterThanOrEqual(box.top);
      expect(at.bottom).toBeLessThanOrEqual(box.bottom);
    }
  });

  it("[tgen.open#cancel] fits a 1280 × 800 window", async () => {
    await show(newTriumphGame());
    await openWizard();

    const box = wizard().element().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  });
});
