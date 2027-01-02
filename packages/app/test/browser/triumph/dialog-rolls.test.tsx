import type { GameState } from "@wargaming/core/model/game-state.ts";
import { newGameFor } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { ROLLING_MESSAGE } from "#/shell/rolling-store.ts";
import { showSharedTable } from "#test/browser/shared-table-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { fixedSource } from "#test/fixtures/shared-server.ts";

const wizard = () => page.getByRole("dialog", { name: "Set up battle" });
const cardDialog = () => page.getByRole("dialog", { name: "Terrain card" });
const wizardButton = (name: string) => wizard().getByRole("button", { name, exact: true });
const player = (name: string) => wizard().getByRole("group", { name, exact: true });
const rollingShown = (dialog: ReturnType<typeof wizard>) =>
  dialog.getByText(ROLLING_MESSAGE).query() !== null;

function newTriumphGame(): GameState {
  let next = 0;
  return newGameFor("triumph", () => `id${String(next++).padStart(19, "0")}`);
}

/** The names of the wizard's controls that are enabled: its buttons, fields and checkboxes. */
function enabledControls(): string[] {
  return [...wizard().element().querySelectorAll("button, input, select, textarea")]
    .filter((control) => !control.matches(":disabled"))
    .filter((control) => !control.closest("[aria-hidden='true']"))
    .map((control) => control.textContent?.trim() || control.getAttribute("aria-label") || "");
}

const focusInWizard = () => wizard().element().contains(document.activeElement);

async function openWizard(): Promise<void> {
  await chooseToolbarItem(page, "Game", "Table", "Set up battle…");
  await expect.element(wizard()).toBeVisible();
}

describe("the dialogs' rolls at a shared table", () => {
  it("[online.dialog-rolls#wait] the wizard is off but Cancel, keeping the focus, until its roll arrives; reopened, it doesn't take the last one's", async () => {
    // Topography: 1 and 6; the advantage roll after it is never answered before "Cancel".
    const { store, arrive } = await showSharedTable(newTriumphGame(), (table) => {
      table.server.random = fixedSource(0, 5, 7);
    });
    await openWizard();
    await userEvent.click(player("Player 1 (far edge)").getByRole("checkbox", { name: "Arable" }));
    await userEvent.click(player("Player 2 (near edge)").getByRole("checkbox", { name: "Dry" }));
    const asked = performance.now();
    await userEvent.click(wizardButton("Roll"));

    expect(enabledControls()).toEqual(["Cancel", "Close"]);
    expect(focusInWizard()).toBe(true);
    expect(rollingShown(wizard())).toBe(false);
    await expect.poll(() => rollingShown(wizard()), { timeout: 5000 }).toBe(true);
    expect(performance.now() - asked).toBeGreaterThanOrEqual(1000);
    expect(enabledControls()).toEqual(["Cancel", "Close"]);

    await arrive();

    await expect.element(wizard().getByText("Player 1 rolled 1, for a score of 1.")).toBeVisible();
    await expect.element(wizard().getByText("Player 2 rolled 6, for a score of 6.")).toBeVisible();
    expect(rollingShown(wizard())).toBe(false);
    await expect.element(wizardButton("Next")).toBeEnabled();
    expect(focusInWizard()).toBe(true);

    await userEvent.click(wizardButton("Next"));
    await userEvent.click(wizardButton("Roll"));
    await userEvent.click(wizardButton("Cancel"));
    await openWizard();
    const arable = player("Player 1 (far edge)").getByRole("checkbox", { name: "Arable" });
    await expect.element(arable).toBeDisabled();
    await arrive();

    await expect.element(arable).toBeEnabled();
    expect(store.getState().rolls).toHaveLength(2);
    expect(
      wizard()
        .getByText(/ rolled /)
        .query(),
    ).toBeNull();
  });

  it("[online.dialog-rolls#card] a card drawn in the Terrain card dialog, closed before its dice arrive, is there when it opens again", async () => {
    const { arrive } = await showSharedTable(newTriumphGame());
    await chooseToolbarItem(page, "Game", "Table", "Terrain card…");
    const draw = cardDialog().getByRole("button", { name: "Draw a card" });

    await userEvent.click(draw);
    await expect.element(draw).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect.element(cardDialog()).not.toBeInTheDocument();
    await arrive();
    await chooseToolbarItem(page, "Game", "Table", "Terrain card…");

    await expect.element(cardDialog().getByRole("img")).toHaveAccessibleName(/^Terrain card 1\. /);
    await expect.element(draw).toBeEnabled();
  });
});
