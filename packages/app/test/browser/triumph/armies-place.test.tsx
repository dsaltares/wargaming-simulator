import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { okState, standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { reserveOf, withArmy } from "@wargaming/core/triumph/army.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { armyImportCommand } from "#/logic/triumph/import-list.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import {
  counter,
  importSample,
  newTriumphGame,
  sampleList,
} from "#test/fixtures/triumph-sample.ts";

const armiesPanel = () => page.getByRole("complementary", { name: "Armies", exact: true });
const part = (player: string) => armiesPanel().getByRole("region", { name: player, exact: true });
const button = (name: string, player = "Player 1") =>
  part(player).getByRole("button", { name, exact: true });
const text = (value: string, player = "Player 1") => part(player).getByText(value, { exact: true });

function imported(...seats: (1 | 2)[]): GameState {
  return seats.reduce(
    (game, seat) =>
      okState(
        applyCommand(
          game,
          seat === 1 ? importSample() : armyImportCommand(2, sampleList(), counter("T")),
        ),
      ),
    newTriumphGame(),
  );
}

function atStep(game: GameState, step: Battle["step"]): GameState {
  return { ...game, battle: { advantage: "b", flankMarches: [], lateCamps: [], step } };
}

async function show(game: GameState) {
  await resetTheme();
  const store = createAppStore(game);
  const camera = createCameraStore();
  const selection = createSelectionStore();
  await render(
    <App store={store} camera={camera} selection={selection} prefersReducedMotion={() => true} />,
  );
  await chooseToolbarItem(page, "Game", "Armies…");
  await expect.element(armiesPanel()).toBeVisible();
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  return { store, camera, selection, applied };
}

/** The clicks of `army.choose#count`: five stands chosen, and one Horde chosen and unchosen. */
async function chooseFive(player = "Player 1") {
  for (const row of ["Chariots, general", "Chariots", "Raiders"]) {
    await userEvent.click(button(`All ${row}`, player));
  }
  await userEvent.click(button("One more Horde", player));
  await userEvent.click(button("One fewer Horde", player));
  await expect.element(text("5 chosen, 23 points", player)).toBeVisible();
}

const placedUnits = (game: GameState, ids: readonly string[]) =>
  game.units
    .filter(({ id }) => ids.includes(id))
    .map(({ name, player, standIds }) => {
      const stand = game.stands.find(({ id }) => id === standIds[0]);
      return [name, player ?? 1, stand?.position.x, stand?.position.y, stand?.facing];
    });

describe('choosing stands in the "Armies" panel', () => {
  it("[army.choose#count] All, + and − choose five stands; an undone and redone import has none chosen", async () => {
    const { store } = await show(newTriumphGame());
    expect(store.dispatch(importSample()).ok).toBe(true);
    await expect.element(text("0 chosen, 0 points")).toBeVisible();
    await expect.element(button("Place")).toBeDisabled();
    await expect.element(button("Place as…")).toBeDisabled();
    await expect.element(button("One fewer Horde")).toBeDisabled();

    await chooseFive();
    await expect.element(button("Place")).toBeEnabled();
    await expect.element(button("Place as…")).toBeEnabled();
    await expect.element(button("All Raiders")).toBeDisabled();
    await expect.element(button("One more Raiders")).toBeDisabled();
    await expect.element(button("One fewer Raiders")).toBeEnabled();
    await expect.element(button("One more Horde")).toBeEnabled();

    store.undo();
    await expect.element(part("Player 1").getByText(/^No army/)).toBeVisible();
    store.redo();
    await expect.element(text("0 chosen, 0 points")).toBeVisible();
    await expect.element(button("Place")).toBeDisabled();
  });

  it("[army.choose#count] each row's buttons and number are told apart by the row, and the focus stays on the row", async () => {
    await show(imported(1));
    const all = button("All Chariots, general");
    await expect
      .element(all)
      .toHaveAccessibleDescription("Chariots with 2 crew · Battle line · 5 points each");
    await expect
      .element(part("Player 1").getByRole("status", { name: "Chariots, general chosen" }))
      .toHaveTextContent("0 chosen");

    (all.element() as HTMLElement).focus();
    await userEvent.keyboard("{Enter}");
    await expect
      .element(part("Player 1").getByRole("status", { name: "Chariots, general chosen" }))
      .toHaveTextContent("1 chosen");
    await expect.element(button("One fewer Chariots, general")).toHaveFocus();
    await userEvent.tab();
    await expect.element(button("One more Chariots")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(text("2 chosen, 10 points")).toBeVisible();

    await userEvent.tab({ shift: true });
    await expect.element(button("One fewer Chariots")).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect.element(button("One fewer Chariots, general")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(text("1 chosen, 5 points")).toBeVisible();
    await expect.element(button("One more Chariots, general")).toHaveFocus();
  });
});

describe('"Place" and "Place as…"', () => {
  it("[army.place-button#row] one army.place lines the five up in Player 1's zone and selects them", async () => {
    const { store, camera, selection, applied } = await show(atStep(imported(1, 2), "centre"));
    expect(camera.getParams().focus).toEqual({ x: 0, y: 0 });
    const reserveBefore = reserveOf(store.getState(), 1);
    await chooseFive();
    await chooseFive("Player 2");
    await userEvent.click(button("One fewer Raiders", "Player 2"));

    await userEvent.click(button("Place"));

    await expect.element(text("0 chosen, 0 points")).toBeVisible();
    expect(applied.map(({ type }) => type)).toEqual(["army.place"]);
    const ids = selection.getSelection().ids;
    expect(selection.getSelection().kind).toBe("units");
    const game = store.getState();
    expect(placedUnits(game, ids)).toEqual([
      ["Chariots", 1, 80, 180, 1800],
      ["Chariots 2", 1, 40, 180, 1800],
      ["Chariots 3", 1, 0, 180, 1800],
      ["Raiders", 1, -40, 170, 1800],
      ["Raiders 2", 1, -80, 170, 1800],
    ]);
    expect(game.units.map(({ id }) => id)).toEqual(ids);
    const before = new Map(reserveBefore.map(({ id, troop }) => [id, troop]));
    expect(game.stands).toHaveLength(5);
    expect(game.stands.map(({ troop }) => troop)).toEqual(
      game.stands.map(({ id }) => before.get(id)),
    );
    expect(game.stands[0]?.troop?.general).toBe(true);
    expect(reserveOf(game, 1)).toHaveLength(7);
    await expect.element(text("4 chosen, 19 points", "Player 2")).toBeVisible();
    await expect.element(armiesPanel()).toBeVisible();

    store.undo();
    expect(reserveOf(store.getState(), 1)).toEqual(reserveBefore);
    expect(store.getState().stands).toEqual([]);
  });

  it("[army.place-where#full] without room nothing is applied, the message shows and the choice stays", async () => {
    const blocker = standAt("B".repeat(21), { shape: "rect", width: 960, depth: 640 }, 0);
    const game = withArmy(
      { ...newTriumphGame(), stands: [blocker], units: [unitOf("U".repeat(21), [blocker.id])] },
      { seat: 1, offTable: [{ id: "R".repeat(21), place: "reserve", troop: { type: "spear" } }] },
    );
    const { applied } = await show(game);
    await userEvent.click(button("One more Spear"));

    await userEvent.click(button("Place"));

    await expect
      .element(page.getByText("No free space on the table for this unit.", { exact: true }))
      .toBeVisible();
    await expect.element(text("1 chosen, 4 points")).toBeVisible();
    expect(applied).toEqual([]);
  });

  it("[army.place-as#dismount] Heavy Foot from Place as… places the Rabble and a Knights on 40 × 15 mm bases", async () => {
    const { store, applied } = await show(imported(1));
    await userEvent.click(button("One more Knights"));
    await userEvent.click(button("All Rabble"));

    await userEvent.click(button("Place as…"));
    await expect.element(page.getByText("Close order foot", { exact: true })).toBeVisible();
    await userEvent.click(page.getByRole("menuitem", { name: "Heavy Foot", exact: true }));

    await expect.element(text("0 chosen, 0 points")).toBeVisible();
    expect(applied.map(({ type }) => type)).toEqual(["army.place"]);
    const { units, stands } = store.getState();
    expect(units.map(({ name }) => name)).toEqual(["Heavy Foot", "Heavy Foot 2"]);
    expect(stands.map(({ base, troop }) => [base, troop])).toEqual([
      [
        { shape: "rect", width: 40, depth: 15 },
        { type: "heavy-foot", note: "Hill and marsh dwellers" },
      ],
      [
        { shape: "rect", width: 40, depth: 15 },
        { type: "heavy-foot", halfPoints: 7, battleLine: "half", note: "Noble knights" },
      ],
    ]);
  });
});
