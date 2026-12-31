import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const GAMES: { name: string; game: () => GameState }[] = [
  { name: "Generic", game: createNewGame },
  { name: "Triumph!", game: () => ({ ...createNewGame(), game: "triumph" }) },
];

/** Shows `game` with an unsaved move, and returns how many times "Home" was chosen so far. */
async function show(game: GameState): Promise<() => number> {
  await resetTheme();
  const store = createAppStore(game);
  const standId = game.stands[0]?.id ?? "";
  expect(store.dispatch({ type: "stand.move", args: { standId, to: { x: 100, y: 0 } } }).ok).toBe(
    true,
  );
  let chosen = 0;
  await render(
    <App
      store={store}
      platform="Windows"
      onHome={() => {
        chosen += 1;
      }}
    />,
  );
  await mountedCamera();
  return () => chosen;
}

describe('"Home" in the Game menu', () => {
  for (const { name, game } of GAMES) {
    it(`[page.leave] in a ${name} game, clicking Home goes home once, with no dialog`, async () => {
      const homes = await show(game());

      await chooseToolbarItem(page, "Game", "Home");

      await expect.poll(homes).toBe(1);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(document.querySelector('[role="menu"]')).toBeNull();
    });

    it(`[page.leave] in a ${name} game, Home is reached and chosen by keyboard`, async () => {
      const homes = await show(game());

      page
        .getByRole("toolbar")
        .getByRole("button", { name: "Game", exact: true })
        .element()
        .focus();
      await userEvent.keyboard("{Enter}");
      await expect.element(page.getByRole("menu", { name: "Game", exact: true })).toBeVisible();
      await userEvent.keyboard("{End}");
      expect(document.activeElement?.textContent).toBe("Home");
      await userEvent.keyboard("{Enter}");

      await expect.poll(homes).toBe(1);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  }
});
