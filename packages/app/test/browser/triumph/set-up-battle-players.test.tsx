import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Player } from "@wargaming/core/model/players.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem, isDisabled, menuItem, openToolbarMenu } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const ANN: Player = { seat: 2, name: "Ann", colour: "blue" };
const BO: Player = { seat: 1, name: "Bo", colour: "red" };
const LONG_A = "Alexander the Great of Macedon, Pharaoh";
const LONG_B = "Darius the Third, Great King of Persia";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const button = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
const text = (line: string) => wizard().getByText(line, { exact: true });

function triumphGame(...players: Player[]): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  return { ...game, players };
}

/** A random source whose first draws give the faces in order, each roll followed by its seed, then count up. */
function scriptedThenCounting(...faces: [number, number][]): () => number {
  const queue = faces.flatMap(([a, b]) => [a - 1, b - 1, 7]);
  let count = 0;
  return () => queue.shift() ?? (count++ * 2654435761) % 2 ** 32;
}

function currentStep(): string | undefined {
  return wizard()
    .getByRole("listitem")
    .elements()
    .find((item) => item.getAttribute("aria-current") === "step")
    ?.textContent?.trim();
}

async function show(game: GameState, random: () => number = scriptedThenCounting()) {
  await resetTheme();
  await render(
    <App store={createAppStore(game)} random={random} prefersReducedMotion={() => true} />,
  );
  await mountedCamera();
}

async function openWizard() {
  await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
  await expect.element(wizard()).toBeVisible();
}

async function rollAndNext(step: string, afterRoll: () => void = () => {}) {
  await userEvent.click(button("Roll"));
  await expect.element(button("Next")).toBeEnabled();
  afterRoll();
  await userEvent.click(button("Next"));
  await expect.poll(currentStep).toBe(step);
}

async function choose(label: string, option: string) {
  await userEvent.click(wizard().getByLabelText(label, { exact: true }));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(wizard().getByLabelText(label, { exact: true })).toHaveTextContent(option);
}

/** Whether nothing in the wizard is wider than the wizard. */
function fitsAcross(): boolean {
  const dialog = wizard().element();
  const right = dialog.getBoundingClientRect().right;
  return Array.from(dialog.querySelectorAll("*")).every(
    (each) => each.getBoundingClientRect().right <= right + 0.5,
  );
}

/** Forest for the far player and Dry for the near one; the far one invaded, with the advantage. */
async function forestToCard(far: string, near: string, afterRoll?: () => void) {
  await userEvent.click(player(far).getByRole("checkbox", { name: "Forest", exact: true }));
  await userEvent.click(player(near).getByRole("checkbox", { name: "Dry", exact: true }));
  await rollAndNext("2. Tactical advantage", afterRoll);
  await rollAndNext("3. Terrain score", afterRoll);
  await rollAndNext("4. Pieces", afterRoll);
  await choose("Piece 1 type", "Marsh");
  await choose("Piece 2 type", "Marsh");
  await choose("Piece 3 type", "Woods");
  await userEvent.click(button("Next"));
  await expect.poll(currentStep).toBe("5. Card");
  await userEvent.click(button("Draw a card"));
}

describe('the "Set up battle" wizard and the game\'s players', () => {
  it("[battle.edges#order] seat 2 Ann, then seat 1 Bo: Ann is far and Bo near", async () => {
    await show(triumphGame(ANN, BO));
    await openWizard();

    await expect.element(player("Ann (far edge)")).toBeVisible();
    await expect.element(player("Bo (near edge)")).toBeVisible();
  });

  it("[tgen.advantage#clear] every step names Ann and Bo", async () => {
    await show(triumphGame(ANN, BO), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await openWizard();
    await userEvent.click(player("Ann (far edge)").getByRole("checkbox", { name: "Forest" }));
    await userEvent.click(player("Bo (near edge)").getByRole("checkbox", { name: "Dry" }));

    await userEvent.click(button("Roll"));
    await expect.element(text("Ann rolled 1, for a score of 1.")).toBeVisible();
    await expect.element(text("Bo rolled 6, for a score of 6.")).toBeVisible();
    await expect.element(text("The battle is in Ann's homeland.")).toBeVisible();
    await userEvent.click(button("Next"));

    await userEvent.click(button("Roll"));
    await expect.element(text("Ann has the tactical advantage, with a score of 1.")).toBeVisible();
    await expect.element(text("Bo may make a flank march.")).toBeVisible();
    await userEvent.click(button("Next"));
    await expect.poll(currentStep).toBe("3. Terrain score");
    await expect
      .element(text("The battlefield is Forest. Ann may change the score by up to 1."))
      .toBeVisible();
  });

  it("[tgen.advantage#clear] the step Card names the player with the advantage", async () => {
    await show(triumphGame(ANN, BO), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await openWizard();

    await forestToCard("Ann (far edge)", "Bo (near edge)");

    await expect.element(text("Ann may turn the card, to choose their base edge.")).toBeVisible();
  });

  it("[battle.edges#order] long names stay inside the wizard at every step", async () => {
    const long = [
      { ...ANN, name: LONG_A },
      { ...BO, name: LONG_B },
    ];
    await show(triumphGame(...long), scriptedThenCounting([1, 6], [2, 1], [1, 2], [1, 1]));
    await openWizard();
    await expect.element(player(`${LONG_A} (far edge)`)).toBeVisible();
    expect(fitsAcross()).toBe(true);

    await forestToCard(`${LONG_A} (far edge)`, `${LONG_B} (near edge)`, () =>
      expect(fitsAcross()).toBe(true),
    );

    await expect
      .element(text(`${LONG_A} may turn the card, to choose their base edge.`))
      .toBeVisible();
    expect(fitsAcross()).toBe(true);
  });

  it("[pack.table-menu#items] with one player Set up battle… is disabled and Terrain card… enabled", async () => {
    await show(triumphGame(ANN));

    const table = await openToolbarMenu(page, "Game", "Table");

    expect(isDisabled(menuItem(table, "Set up battle…"))).toBe(true);
    expect(isDisabled(menuItem(table, "Terrain card…"))).toBe(false);
  });
});
