import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { chooseToolbarItem, type Screen } from "./toolbar.ts";

export const newGameDialog = () => page.getByRole("dialog", { name: "New game" });
export const newGameField = () => newGameDialog().getByLabelText("Game", { exact: true });
export const setUpBattleField = () =>
  newGameDialog().getByRole("checkbox", { name: "Set up the battle", exact: true });

/**
 * Picks `pack` in the open "New game" dialog's "Game" list, unchecks "Set up the battle" where the
 * pack has it, and clicks "Create".
 */
export async function createInNewGameDialog(pack = "Generic"): Promise<void> {
  await expect.element(newGameDialog()).toBeVisible();
  await userEvent.click(newGameField());
  await userEvent.click(page.getByRole("option", { name: pack, exact: true }));
  await expect.element(newGameField()).toHaveTextContent(pack);
  if (setUpBattleField().query() !== null) {
    await userEvent.click(setUpBattleField());
  }
  await expect
    .poll(() => setUpBattleField().query()?.getAttribute("aria-checked") ?? "false")
    .toBe("false");
  await userEvent.click(newGameDialog().getByRole("button", { name: "Create", exact: true }));
  await expect.element(newGameDialog()).not.toBeInTheDocument();
}

/** Chooses "New game" in the "Game" menu of a saved game, then creates a game of `pack`. */
export async function startNewGame(screen: Screen, pack = "Generic"): Promise<void> {
  await chooseToolbarItem(screen, "Game", "New game");
  await createInNewGameDialog(pack);
}
