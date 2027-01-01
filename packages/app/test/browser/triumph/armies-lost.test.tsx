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
  it("[army.lost-section#mistakes] Back to reserve on a Horde, then Remove on the camp", async () => {
    const { applied } = await show(sampleWithLosses());
    await expect.element(button("Back to reserve: Chariots, general")).toBeVisible();
    const row = lost().getByRole("listitem").first().element();
    expect([...row.querySelectorAll("div > span, p")].map((each) => each.textContent)).toEqual([
      "Chariots, general",
      "1",
      "Chariots with 2 crew · Battle line · 5 points each",
    ]);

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
