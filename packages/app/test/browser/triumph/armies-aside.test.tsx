import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import { type OffTableStand, withArmy } from "@wargaming/core/triumph/army.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { chooseToolbarItem } from "#test/browser/toolbar.ts";
import { newTriumphGame } from "#test/fixtures/triumph-sample.ts";

const armiesPanel = () => page.getByRole("complementary", { name: "Armies", exact: true });
const part = () => armiesPanel().getByRole("region", { name: "Player 1", exact: true });
const button = (name: string) => part().getByRole("button", { name, exact: true });
const text = (value: string) => part().getByText(value, { exact: true });

const id = (letter: string) => letter.repeat(21);

function withReserve(...stands: [string, OffTableStand["troop"]][]): GameState {
  return withArmy(newTriumphGame(), {
    seat: 1,
    offTable: stands.map(([letter, troop]) => ({ id: id(letter), place: "reserve", troop })),
  });
}

async function show(game: GameState) {
  await resetTheme();
  const store = createAppStore(game);
  await render(
    <App
      store={store}
      camera={createCameraStore()}
      selection={createSelectionStore()}
      prefersReducedMotion={() => true}
    />,
  );
  await chooseToolbarItem(page, "Game", "Armies…");
  await expect.element(armiesPanel()).toBeVisible();
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  return { store, applied };
}

const twoSkirmishers = () =>
  withReserve(["A", { type: "skirmishers" }], ["B", { type: "skirmishers" }]);

describe('"Set aside" and "Remove"', () => {
  it("[army.aside-button#bowmen] both Skirmishers set aside can support 3 stands each, and one comes back to the reserve", async () => {
    const { applied } = await show(twoSkirmishers());
    await userEvent.click(button("All Skirmishers"));

    await userEvent.click(button("Set aside"));

    await expect.element(text("Set aside: 2 stands, 6 points")).toBeVisible();
    await expect.element(text("Each can support 3 stands.")).toBeVisible();
    await expect.element(text("Reserve: 0 stands, 0 points")).toBeVisible();
    await expect.element(text("0 chosen, 0 points")).toBeVisible();
    expect(applied).toEqual([
      { type: "army.set-place", args: { standIds: [id("A"), id("B")], place: "aside" } },
    ]);

    await userEvent.click(button("Back to reserve: Skirmishers"));

    await expect.element(text("Set aside: 1 stand, 3 points")).toBeVisible();
    await expect.element(text("Reserve: 1 stand, 3 points")).toBeVisible();
    expect(applied.at(-1)).toEqual({
      type: "army.set-place",
      args: { standIds: [id("A")], place: "reserve" },
    });
  });

  it("[army.aside-button#bowmen] a stand set aside, brought back and placed keeps its troop, and the points add up", async () => {
    const troop = { type: "spear", halfPoints: 9, note: "Hoplites" } as const;
    const { store } = await show(withReserve(["A", troop], ["B", { type: "horde" }]));
    await userEvent.click(button("All Spear"));
    await userEvent.click(button("Set aside"));
    await expect.element(text("Set aside: 1 stand, 4.5 points")).toBeVisible();
    await expect.element(text("Reserve: 1 stand, 2 points")).toBeVisible();

    await userEvent.click(button("Back to reserve: Spear"));
    await expect.element(text("Reserve: 2 stands, 6.5 points")).toBeVisible();
    await userEvent.click(button("All Spear"));
    await userEvent.click(button("Place"));

    await expect.element(text("On the table: 1 stand, 4.5 points")).toBeVisible();
    await expect.element(text("Reserve: 1 stand, 2 points")).toBeVisible();
    expect(store.getState().stands.map((stand) => [stand.id, stand.troop])).toEqual([
      [id("A"), troop],
    ]);
  });

  it("[army.aside-button#remove] Remove applies one army.discard with the stand chosen", async () => {
    const { applied } = await show(twoSkirmishers());
    await expect.element(button("Remove")).toBeDisabled();
    await expect.element(button("Set aside")).toBeDisabled();
    await userEvent.click(button("One more Skirmishers"));

    await userEvent.click(button("Remove"));

    await expect.element(text("Reserve: 1 stand, 3 points")).toBeVisible();
    expect(applied).toEqual([{ type: "army.discard", args: { standIds: [id("A")] } }]);
  });
});

/** The `unit.add` of a "Camp" for "Player 1" at (0, 200). */
function addCamp(): Command {
  const camp: Stand = {
    ...standAt(id("C"), { shape: "rect", width: 80, depth: 40 }, 0, 200),
    camp: "camp",
  };
  return {
    type: "unit.add",
    args: { unit: unitOf(id("U"), [camp.id], undefined, "Camp"), stands: [camp] },
  };
}

describe('"Garrison camp"', () => {
  it("[army.garrison-button#camp] enabled for one stand while a camp has no garrison; the row names the camp", async () => {
    const { store, applied } = await show(
      withReserve(["S", { type: "spear" }], ["H", { type: "horde" }]),
    );
    await userEvent.click(button("One more Horde"));
    await expect.element(button("Garrison camp")).toBeDisabled();

    expect(store.dispatch(addCamp()).ok).toBe(true);
    await expect.element(button("Garrison camp")).toBeEnabled();
    await userEvent.click(button("Garrison camp"));
    await userEvent.click(button("One more Spear"));

    await expect.element(button("Garrison camp")).toBeDisabled();
    await expect.element(text("Garrison: 1 stand, 2 points")).toBeVisible();
    const row = part().getByRole("listitem").filter({ hasText: "in Camp" });
    await expect.element(row.getByText("Horde", { exact: true })).toBeVisible();
    expect(applied.at(-1)).toEqual({
      type: "army.set-place",
      args: { standIds: [id("H")], place: "garrison", camp: id("C") },
    });
    expect(store.getState().units[0]?.tokens).toEqual([{ kind: "garrisoned", count: 1 }]);
    await expect
      .poll(() => getScene()?.getObjectByName(`token:${id("U")}:garrisoned`))
      .toBeDefined();
  });

  it("[army.garrison-button#camp] two stands chosen can't garrison a camp", async () => {
    const game = withReserve(["S", { type: "spear" }], ["H", { type: "horde" }]);
    const { store } = await show(game);
    expect(store.dispatch(addCamp()).ok).toBe(true);
    await userEvent.click(button("One more Horde"));
    await userEvent.click(button("One more Spear"));

    await expect.element(button("Garrison camp")).toBeDisabled();
  });
});
