import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { NEW_GAME_UNIT_ID, newGame } from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { CLIPBOARD_KEY } from "#/renderer/clipboard-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { startNewGame } from "./new-game.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, isDisabled, menuItem, openToolbarMenu } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const TRIUMPH = "Triumph!";

type Shown = { applied: Command[] };

async function show(game: GameState, selected: Selection): Promise<Shown> {
  await resetTheme();
  const store = createAppStore(game);
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  await render(
    <App
      store={store}
      selection={createSelectionStore(selected)}
      platform="Windows"
      clipboard={localStorage}
    />,
  );
  await mountedCamera();
  return { applied };
}

const choose = (item: string) => chooseToolbarItem(page, "Edit", item);

async function pasteEnabled(): Promise<boolean> {
  const menu = await openToolbarMenu(page, "Edit");
  const enabled = !isDisabled(menuItem(menu, "Paste"));
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return enabled;
}

/** Dispatches Ctrl+V at the page; returns the event to read its default. */
function pressCtrlV(): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "v",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

afterEach(() => {
  localStorage.removeItem(CLIPBOARD_KEY);
});

describe("the clipboard belongs to a pack", () => {
  it("[pack.clipboard#other-pack] a Generic copy leaves Paste disabled and Ctrl+V inert in Triumph!, and works again in Generic", async () => {
    localStorage.removeItem(CLIPBOARD_KEY);
    const { applied } = await show(newGame(), { kind: "units", ids: [NEW_GAME_UNIT_ID] });
    await choose("Copy");

    await startNewGame(page, TRIUMPH);
    const before = applied.length;
    expect(await pasteEnabled()).toBe(false);
    const event = pressCtrlV();

    expect(event.defaultPrevented).toBe(false);
    expect(applied.length).toBe(before);
    expect(localStorage.getItem(CLIPBOARD_KEY)).not.toBeNull();

    await startNewGame(page);
    expect(await pasteEnabled()).toBe(true);
  });
});
