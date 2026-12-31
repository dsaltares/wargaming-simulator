import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  standAt,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { CLIPBOARD_KEY } from "#/renderer/clipboard-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { startNewGame } from "#test/browser/new-game.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem, isDisabled, menuItem, openToolbarMenu } from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const SPEARS_UNIT = "SpearsUnit0000000000A";
const SPEARS_STAND = "SpearsStand000000000A";
const TRIUMPH = "Triumph!";

/** A Triumph! game with one unit "Spears" on a 40 × 15 mm stand at (0, 0). */
function triumphSpears(): GameState {
  const stand = standAt(SPEARS_STAND, { shape: "rect", width: 40, depth: 15 }, 0);
  const unit = unitOf(SPEARS_UNIT, [SPEARS_STAND], undefined, "Spears");
  return { ...tableWithUnits({ unit, stands: [stand] }), game: "triumph" };
}

type Shown = { store: AppStore; applied: Command[] };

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
  return { store, applied };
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

  it("[pack.clipboard#same-pack] Spears copied in Triumph!, then a new Triumph! game and Paste, has one unit Spears", async () => {
    localStorage.removeItem(CLIPBOARD_KEY);
    const { store } = await show(triumphSpears(), { kind: "units", ids: [SPEARS_UNIT] });
    await choose("Copy");
    expect(localStorage.getItem(CLIPBOARD_KEY)).toContain('"version":1,"game":"triumph","paste"');

    await startNewGame(page, TRIUMPH);
    expect(store.getState().units).toEqual([]);
    await choose("Paste");

    expect(store.getState().units.map(({ name }) => name)).toEqual(["Spears"]);
  });
});
