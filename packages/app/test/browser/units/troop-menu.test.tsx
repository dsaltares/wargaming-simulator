import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { isDisabled, menuItem, openToolbarMenu } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const A = "stand-A-0000000000000";

/** A Triumph! game with one unit of one 40 × 30 mm stand. */
function triumphGame(stand: Partial<Stand> = {}): GameState {
  return {
    ...tableWith({ ...standAt(A, { shape: "rect", width: 40, depth: 30 }, 0), ...stand }),
    game: "triumph",
  };
}

describe('"General" in the "Edit unit" menu', () => {
  let store: AppStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    const unitId = game.units[0]?.id ?? "";
    await render(
      <App
        store={store}
        selection={createSelectionStore({ kind: "units", ids: [unitId] })}
        platform="Windows"
      />,
    );
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${A}`)).toBeTruthy();
  }

  async function generalItem(): Promise<HTMLElement> {
    return menuItem(await openToolbarMenu(page, "Edit", "Edit unit"), "General");
  }

  const checked = (item: HTMLElement) => item.getAttribute("aria-checked") === "true";

  afterEach(() => unsubscribe());

  it("[troop.menu#toggle] General is checked after the first choice and toggles back", async () => {
    await show(triumphGame({ troop: { type: "elephants" } }));

    const first = await generalItem();
    expect(checked(first)).toBe(false);
    await userEvent.click(first);

    const second = await generalItem();
    expect(checked(second)).toBe(true);
    await userEvent.click(second);

    expect(applied).toEqual([
      { type: "stand.set-general", args: { standId: A, general: true } },
      { type: "stand.set-general", args: { standId: A, general: false } },
    ]);
    expect(checked(await generalItem())).toBe(false);
    await userEvent.keyboard("{Escape}");

    store.undo();
    expect(checked(await generalItem())).toBe(true);
    await userEvent.keyboard("{Escape}");
  });

  it("[troop.menu#no-troop] General is unchecked and disabled without a troop", async () => {
    await show(triumphGame());

    const item = await generalItem();
    expect(checked(item)).toBe(false);
    expect(isDisabled(item)).toBe(true);
    await userEvent.keyboard("{Escape}");
  });
});
