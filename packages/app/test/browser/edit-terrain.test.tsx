import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Units } from "#/logic/units.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const HILL = "HiLLAAq8_Pw3rTz-k7Ld5";
const RIVER = "RiVeRAq8_Pw3rTz-k7Ld5";
const HOUSE = "HouSEAq8_Pw3rTz-k7Ld5";

const PIECES: Record<string, TerrainPiece> = {
  [HILL]: {
    id: HILL,
    kind: "hill",
    position: { x: 0, y: 0 },
    facing: 0,
    size: { type: "area", outline: "oval", width: 305, depth: 203, height: 38 },
  },
  [RIVER]: {
    id: RIVER,
    kind: "river",
    position: { x: 0, y: 300 },
    facing: 0,
    size: {
      type: "path",
      width: 100,
      points: [
        { x: -300, y: 0 },
        { x: 300, y: 0 },
      ],
    },
  },
  [HOUSE]: {
    id: HOUSE,
    kind: "house",
    position: { x: 400, y: -300 },
    facing: 0,
    size: { type: "model" },
  },
} as Record<string, TerrainPiece>;

function unitsStore(units: Units) {
  let saved: string | null = `"${units}"`;
  return createUnitsStore(() => ({
    getItem: () => saved,
    setItem: (_key, value) => {
      saved = value;
    },
  }));
}

function withPieces(...ids: string[]): GameState {
  return { ...createNewGame(), terrain: ids.map((id) => PIECES[id] as TerrainPiece) };
}

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const dialog = () => page.getByRole("dialog", { name: "Edit terrain" });
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

describe("the Edit terrain dialog", () => {
  let store: AppStore;
  let applied: unknown[];

  async function show(game: GameState, units: Units = "in") {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={unitsStore(units)} platform="Windows" />);
    await mountedCamera();
    for (const { id } of game.terrain) {
      await expect.poll(() => getScene()?.getObjectByName(`terrain-pick:${id}`)).toBeTruthy();
    }
    applied = [];
    store.onApplied((command) => applied.push(command));
  }

  async function selectAllInTerrainMode() {
    await userEvent.click(toolbarButton("Terrain"));
    await expect.poll(() => bridge().getTerrainMode()).toBe(true);
    await userEvent.keyboard("{Control>}a{/Control}");
  }

  async function openEdit() {
    await userEvent.click(toolbarButton("Edit terrain"));
    await expect.element(dialog()).toBeVisible();
  }

  const piece = (id: string) => store.getState().terrain.find((other) => other.id === id);

  it("[terrain-edit.dialog#hill] Height 3 in and Save applies one terrain.resize to a 76 mm tall hill", async () => {
    await show(withPieces(HILL));
    await selectAllInTerrainMode();
    await openEdit();

    await expect.element(field("Width")).toHaveValue("12.0");
    await expect.element(field("Depth")).toHaveValue("8.0");
    await userEvent.fill(field("Height"), "3");
    await userEvent.click(dialogButton("Save"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "terrain.resize",
        args: {
          terrainId: HILL,
          size: { type: "area", outline: "oval", width: 305, depth: 203, height: 76 },
        },
      },
    ]);
    expect(piece(HILL)?.size).toEqual({
      type: "area",
      outline: "oval",
      width: 305,
      depth: 203,
      height: 76,
    });
  });

  it("[terrain-edit.dialog#model] with one house selected in terrain mode, Edit terrain is disabled", async () => {
    await show(withPieces(HOUSE));
    await selectAllInTerrainMode();

    expect(bridge().getTerrainSelection()).toEqual([HOUSE]);
    await expect.element(toolbarButton("Edit terrain")).toBeDisabled();
  });

  it("[terrain-edit.dialog] disabled outside terrain mode, with nothing selected and with two pieces selected", async () => {
    await show(withPieces(HILL, RIVER));
    await expect.element(toolbarButton("Edit terrain")).toBeDisabled();

    await selectAllInTerrainMode();
    expect(bridge().getTerrainSelection()).toEqual([HILL, RIVER]);
    await expect.element(toolbarButton("Edit terrain")).toBeDisabled();

    await userEvent.click(toolbarButton("Select"));
    await userEvent.click(page.getByRole("menuitem", { name: /^Deselect all/ }));
    await expect.element(toolbarButton("Edit terrain")).toBeDisabled();
  });

  it("[terrain-edit.dialog] Save with no change, Cancel and Escape apply nothing", async () => {
    await show(withPieces(RIVER), "cm");
    await selectAllInTerrainMode();

    await openEdit();
    await expect.element(field("Width")).toHaveValue("10.0");
    await userEvent.click(dialogButton("Save"));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openEdit();
    await userEvent.fill(field("Width"), "20");
    await userEvent.click(dialogButton("Cancel"));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openEdit();
    await userEvent.fill(field("Width"), "20");
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(applied).toEqual([]);
    expect(piece(RIVER)).toEqual(PIECES[RIVER]);
  });

  it("[terrain-edit.dialog] a path's new Width resizes it and keeps its points; an invalid one disables Save", async () => {
    await show(withPieces(RIVER), "cm");
    await selectAllInTerrainMode();
    await openEdit();

    await userEvent.fill(field("Width"), "31");
    await expect.element(dialog().getByText("Enter a width from 1 to 30 cm.")).toBeVisible();
    await expect.element(dialogButton("Save")).toBeDisabled();
    await userEvent.fill(field("Width"), "15");
    await userEvent.click(dialogButton("Save"));

    await expect.poll(() => applied).toHaveLength(1);
    expect(applied[0]).toEqual({
      type: "terrain.resize",
      args: { terrainId: RIVER, size: { type: "path", width: 150 } },
    });
    expect(piece(RIVER)?.size).toEqual({ ...PIECES[RIVER]?.size, width: 150 });
  });
});
