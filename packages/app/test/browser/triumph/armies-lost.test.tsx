import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { LOST_CAMP_ID, sampleWithLosses } from "#test/fixtures/triumph-losses.ts";

const armiesPanel = () => page.getByRole("complementary", { name: "Armies", exact: true });
const part = (player: string) => armiesPanel().getByRole("region", { name: player, exact: true });
const lost = () => part("Player 1").getByRole("region", { name: /^Lost: / });
const button = (name: string) => lost().getByRole("button", { name, exact: true });
const text = (value: string) => part("Player 1").getByText(value, { exact: true });

/** The texts of the "Lost" section, from top to bottom, heading and rows included. */
function lostTexts(): string[] {
  const element = lost().element();
  return [...element.querySelectorAll("h4, p, li > div > span")].map(
    (each) => each.textContent ?? "",
  );
}

async function show(game: GameState) {
  await resetTheme();
  const store = createAppStore(game);
  await render(<App store={store} prefersReducedMotion={() => true} />);
  await chooseToolbarItem(page, "Game", "Armies…");
  await expect.element(armiesPanel()).toBeVisible();
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  return { store, applied };
}

describe('the "Lost" section', () => {
  it("[army.lost-section#rows] reads the lost general, two Horde and the camp above the reserve", async () => {
    await show(sampleWithLosses());

    await expect.element(text("Lost: 4 stands, 17 of 16 points")).toBeVisible();
    expect(lostTexts()).toEqual([
      "Lost: 4 stands, 17 of 16 points",
      "Chariots, general",
      "1",
      "Chariots with 2 crew · Battle line · 5 points each",
      "Horde",
      "2",
      "Battle line · 2 points each",
      "Fortified Camp",
      "1",
      "8 points each",
    ]);
    const headings = [...part("Player 1").element().querySelectorAll("h4")].map(
      (each) => each.textContent,
    );
    expect(headings.slice(0, 2)).toEqual([
      "Lost: 4 stands, 17 of 16 points",
      "Reserve: 9 stands, 33.5 points",
    ]);
    await expect
      .element(part("Player 2").getByText("On the table: 1 stand, 4 points"))
      .toBeVisible();
    expect(
      part("Player 2")
        .getByText(/^Lost: /)
        .query(),
    ).toBeNull();
  });

  it("[army.lost-section#mistakes] Back to reserve on a Horde, then Remove on the camp", async () => {
    const { applied } = await show(sampleWithLosses());
    await expect.element(button("Back to reserve: Chariots, general")).toBeVisible();

    await userEvent.click(button("Back to reserve: Horde"));

    await expect.element(text("Lost: 3 stands, 15 of 16 points")).toBeVisible();
    expect(applied).toEqual([
      { type: "army.set-place", args: { standIds: [expect.any(String)], place: "reserve" } },
    ]);

    await userEvent.click(button("Remove: Fortified Camp"));

    await expect.element(text("Lost: 2 stands, 7 of 16 points")).toBeVisible();
    await expect.element(text("Reserve: 10 stands, 35.5 points")).toBeVisible();
    expect(applied.slice(1)).toEqual([
      { type: "army.discard", args: { standIds: [LOST_CAMP_ID] } },
    ]);
  });
});
