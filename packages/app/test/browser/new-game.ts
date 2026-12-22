import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { chooseToolbarItem, type Screen } from "./toolbar.ts";

export const newGameDialog = () => page.getByRole("dialog", { name: "New game" });
export const newGameField = () => newGameDialog().getByLabelText("Game", { exact: true });

/** Picks `pack` in the open "New game" dialog's "Game" list. */
export async function chooseInGameList(pack: string): Promise<void> {
  await userEvent.click(newGameField());
  await userEvent.click(page.getByRole("option", { name: pack, exact: true }));
  await expect.element(newGameField()).toHaveTextContent(pack);
}

/** Picks `pack` in the open "New game" dialog's "Game" list and clicks "Create". */
export async function createInNewGameDialog(pack = "Generic"): Promise<void> {
  await expect.element(newGameDialog()).toBeVisible();
  await chooseInGameList(pack);
  await userEvent.click(newGameDialog().getByRole("button", { name: "Create", exact: true }));
  await expect.element(newGameDialog()).not.toBeInTheDocument();
}

/** Chooses "New game" in the "Game" menu of a saved game, then creates a game of `pack`. */
export async function startNewGame(screen: Screen, pack = "Generic"): Promise<void> {
  await chooseToolbarItem(screen, "Game", "New game");
  await createInNewGameDialog(pack);
}
