import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { MAP_GROUPS, withIds } from "#/logic/table-setup.ts";
import type { Units } from "#/logic/units.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { mountedCamera } from "./view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;
const OFF_TABLE = "Some pieces would be off the table. Move them first.";

function unitsStore(units: Units) {
  let saved: string | null = `"${units}"`;
  return createUnitsStore(() => ({
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  }));
}

function openBattle(game: GameState): GameState {
  const map = MAP_GROUPS[0]?.maps.find((each) => each.id === "tow-open-battle");
  if (map === undefined) {
    throw new Error("No Open Battle map");
  }
  let id = 0;
  const deployment = withIds(map.layout(game.table), () => `zone-${id++}`.padEnd(21, "0"));
  return { ...game, deployment };
}

const dialog = () => page.getByRole("dialog", { name: "Table setup" });
const field = (label: string) => dialog().getByLabelText(label, { exact: true });
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

async function choose(label: string, option: string) {
  await userEvent.click(field(label));
  await userEvent.click(page.getByRole("option", { name: option, exact: true }));
  await expect.element(field(label)).toHaveTextContent(option);
}

async function optionNames(label: string): Promise<string[]> {
  await userEvent.click(field(label));
  await expect.element(page.getByRole("listbox")).toBeVisible();
  const names = page
    .getByRole("option")
    .elements()
    .map((option) => option.textContent?.trim() ?? "");
  await userEvent.keyboard("{Escape}");
  return names;
}

describe("the Table setup dialog", () => {
  let store: AppStore;
  let applied: Command[];

  async function show(units: Units = "in", game: GameState = createNewGame()) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={unitsStore(units)} />);
    await mountedCamera();
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  async function openSetup() {
    await chooseToolbarItem(page, "Game", "Table", "Setup…");
    await expect.element(dialog()).toBeVisible();
  }

  it("[setup.dialog#new-game] opens on a new game with 6 × 4 ft, 72.0 × 48.0 disabled, None and Mirror off", async () => {
    await show("in");

    await openSetup();

    await expect.element(field("Size")).toHaveTextContent("6 × 4 ft");
    await expect.element(field("Width")).toHaveValue("72.0");
    await expect.element(field("Depth")).toHaveValue("48.0");
    await expect.element(field("Width")).toBeDisabled();
    await expect.element(field("Depth")).toBeDisabled();
    await expect.element(field("Deployment")).toHaveTextContent("None");
    await expect.element(field("Mirror")).not.toBeChecked();
    await expect.element(field("Mirror")).toBeDisabled();
    const deployments = await optionNames("Deployment");
    expect(deployments[0]).toBe("None");
    expect(deployments).not.toContain("Keep current");
  });

  it("[setup.dialog#custom-size] opens on a 1000 × 700 mm table with a deployment as Custom, 100.0 × 70.0 cm, Keep current", async () => {
    const game = openBattle(createNewGame());
    await show("cm", openBattle({ ...game, table: { ...game.table, width: 1000, depth: 700 } }));

    await openSetup();

    await expect.element(field("Size")).toHaveTextContent("Custom");
    await expect.element(field("Width")).toHaveValue("100.0");
    await expect.element(field("Depth")).toHaveValue("70.0");
    await expect.element(field("Width")).toBeEnabled();
    await expect.element(field("Depth")).toBeEnabled();
    await expect.element(field("Deployment")).toHaveTextContent("Keep current");
  });

  it("[setup.dialog#cancel] Cancel closes the dialog without applying a command", async () => {
    await show();
    await openSetup();
    await choose("Size", "2 × 2 ft");

    await userEvent.click(dialogButton("Cancel"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
    expect(store.getState().table.width).toBe(1829);
  });

  it("[setup.dialog#cancel] Escape closes the dialog without applying a command", async () => {
    await show();
    await openSetup();
    await choose("Size", "2 × 2 ft");

    await userEvent.keyboard("{Escape}");

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
  });

  it("[setup.dialog-apply#map] applying Open Battle on 6 × 4 applies one table.setup, undone in one step", async () => {
    await show();
    await openSetup();
    await choose("Deployment", "Open Battle");

    await userEvent.click(dialogButton("Apply"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatchObject({ type: "table.setup", args: { width: 1829, depth: 1219 } });
    const deployment = store.getState().deployment;
    expect(deployment?.lines).toEqual([]);
    expect(deployment?.zones).toEqual([
      {
        id: expect.stringMatching(NEW_ID),
        name: "Deployment Zone A",
        side: "a",
        outline: [
          { x: -914.5, y: 304.8 },
          { x: 914.5, y: 304.8 },
          { x: 914.5, y: 609.5 },
          { x: -914.5, y: 609.5 },
        ],
      },
      {
        id: expect.stringMatching(NEW_ID),
        name: "Deployment Zone B",
        side: "b",
        outline: [
          { x: -914.5, y: -609.5 },
          { x: 914.5, y: -609.5 },
          { x: 914.5, y: -304.8 },
          { x: -914.5, y: -304.8 },
        ],
      },
    ]);

    store.undo();

    expect(store.getState().deployment).toBeUndefined();
  });

  it("[setup.dialog-apply#keep] 4 × 4 ft with Keep current resizes and keeps the same zones", async () => {
    const game = openBattle(createNewGame());
    await show("in", game);
    await openSetup();
    await choose("Size", "4 × 4 ft");

    await userEvent.click(dialogButton("Apply"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toHaveLength(1);
    const { table, deployment } = store.getState();
    expect({ width: table.width, depth: table.depth }).toEqual({ width: 1219, depth: 1219 });
    expect(deployment).toEqual(game.deployment);
  });

  it("[setup.dialog-apply#nothing] Apply on a new game applies nothing and closes", async () => {
    await show();
    await openSetup();

    await userEvent.click(dialogButton("Apply"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
  });

  it("[setup.dialog-apply#off-table] 2 × 2 ft with a stand at (800, 0) stays open with the message", async () => {
    const game = createNewGame();
    await show("in", {
      ...game,
      stands: game.stands.map((stand) => ({ ...stand, position: { x: 800, y: 0 } })),
    });
    await openSetup();
    await choose("Size", "2 × 2 ft");

    await userEvent.click(dialogButton("Apply"));

    await expect.element(dialog().getByText(OFF_TABLE)).toBeVisible();
    expect(applied).toEqual([]);
    await expect.element(dialog()).toBeVisible();
  });
});
