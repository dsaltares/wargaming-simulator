import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import type { UnitsChoice } from "#/logic/units.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem, toolbarItemEnabled } from "./toolbar.ts";
import { storedUnits } from "./units-helpers.ts";
import { mountedCamera } from "./view-helpers.ts";

const HILL = "HiLLAAq8_Pw3rTz-k7Ld5";
const RIVER = "RiVeRAq8_Pw3rTz-k7Ld5";
const HOUSE = "HouSEAq8_Pw3rTz-k7Ld5";
const COAST = "CoaSTAq8_Pw3rTz-k7Ld5";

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
  [COAST]: {
    id: COAST,
    kind: "coast",
    position: { x: -460, y: 0 },
    facing: 900,
    size: { type: "area", outline: "shore", width: 640, depth: 40 },
  },
} as Record<string, TerrainPiece>;

function wood(id: string, x: number, width: number, depth: number): TerrainPiece {
  return {
    id,
    kind: "wood",
    position: { x, y: 0 },
    facing: 0,
    size: { type: "area", outline: "oval", width, depth },
  };
}

const POND: TerrainPiece = {
  id: "PoNDAq8_Pw3rTz-k7Ld5x",
  kind: "pond",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 200, depth: 150 },
};

function triumphWithPieces(...terrain: TerrainPiece[]): GameState {
  return { ...newGameFor(PACKS.triumph, nanoid), terrain };
}

function withPieces(...ids: string[]): GameState {
  return { ...createNewGame(), terrain: ids.map((id) => PIECES[id] as TerrainPiece) };
}

function triumphWith(...ids: string[]): GameState {
  const game = newGameFor(PACKS.triumph, nanoid);
  return { ...game, terrain: ids.map((id) => PIECES[id] as TerrainPiece) };
}

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const dialog = () => page.getByRole("dialog", { name: "Edit terrain" });
const editTerrainEnabled = () => toolbarItemEnabled(page, "Edit", "Edit terrain");
const field = (label: string) => dialog().getByLabelText(label);
const dialogButton = (name: string) => dialog().getByRole("button", { name, exact: true });

describe("the Edit terrain dialog", () => {
  let store: AppStore;
  let applied: unknown[];

  async function show(game: GameState, units: UnitsChoice = "in") {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} units={storedUnits(store, units)} platform="Windows" />);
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
    await chooseToolbarItem(page, "Edit", "Edit terrain");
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
    expect(await editTerrainEnabled()).toBe(false);
  });

  it("[terrain-edit.dialog] disabled outside terrain mode, with nothing selected and with two pieces selected", async () => {
    await show(withPieces(HILL, RIVER));
    expect(await editTerrainEnabled()).toBe(false);

    await selectAllInTerrainMode();
    expect(bridge().getTerrainSelection()).toEqual([HILL, RIVER]);
    expect(await editTerrainEnabled()).toBe(false);

    await chooseToolbarItem(page, "Edit", "Deselect all");
    expect(await editTerrainEnabled()).toBe(false);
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

  it("[terrain-edit.dialog#coast] a coast shows only Depth, 2.0 MU, and a Depth of 3 makes it 640 × 60 mm at (-450, 0)", async () => {
    await show(triumphWith(COAST));
    await selectAllInTerrainMode();
    await openEdit();

    const inputs = dialog().getByRole("textbox").elements();
    expect(inputs).toHaveLength(1);
    expect(dialog().getByRole("combobox").elements()).toHaveLength(0);
    await expect.element(field("Depth")).toHaveValue("2.0");
    await userEvent.fill(field("Depth"), "3.1");
    await expect.element(dialog().getByText("Enter a depth from 1.5 to 3 MU.")).toBeVisible();
    await expect.element(dialogButton("Save")).toBeDisabled();
    await userEvent.fill(field("Depth"), "3");
    await userEvent.click(dialogButton("Save"));

    await expect.poll(() => applied).toHaveLength(1);
    expect(applied[0]).toEqual({
      type: "terrain.resize",
      args: {
        terrainId: COAST,
        size: { type: "area", outline: "shore", width: 640, depth: 60 },
      },
    });
    expect(piece(COAST)).toEqual({
      ...PIECES[COAST],
      position: { x: -450, y: 0 },
      size: { type: "area", outline: "shore", width: 640, depth: 60 },
    });
  });

  it("[pack.terrain-ranges#river] in Triumph!, a stream's Width must be from 1 to 2 MU, and 2 makes it 40 mm wide", async () => {
    await show(triumphWith(RIVER));
    await selectAllInTerrainMode();
    await openEdit();

    await expect.element(field("Width")).toHaveValue("5.0");
    await expect.element(dialog().getByText("Enter a width from 1 to 2 MU.")).toBeVisible();
    await expect.element(dialogButton("Save")).toBeDisabled();
    await userEvent.fill(field("Width"), "2");
    await userEvent.click(dialogButton("Save"));

    await expect.poll(() => applied).toHaveLength(1);
    expect(applied[0]).toEqual({
      type: "terrain.resize",
      args: { terrainId: RIVER, size: { type: "path", width: 40 } },
    });
  });

  it("[terrain-edit.dialog] Save on a coast without a change applies nothing", async () => {
    await show(withPieces(COAST), "cm");
    await selectAllInTerrainMode();
    await openEdit();

    await expect.element(field("Depth")).toHaveValue("4.0");
    await userEvent.click(dialogButton("Save"));

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([]);
    expect(piece(COAST)).toEqual(PIECES[COAST]);
  });

  const Sizes = [
    { width: 140, depth: 120, size: "Small", messages: [] },
    { width: 200, depth: 160, size: "Large", messages: [] },
    {
      width: 305,
      depth: 203,
      size: "Large",
      messages: ["Enter a width from 6 to 12 MU.", "Enter a depth from 6 to 8 MU."],
    },
  ];
  for (const { width, depth, size, messages } of Sizes) {
    it(`[pack.terrain-edit#sizes] an oval wood of ${width} × ${depth} mm reads ${size}${messages.length > 0 ? ", shows its messages and disables Save" : ""}`, async () => {
      await show(triumphWithPieces(wood("WooDAAq8_Pw3rTz-k7Ld5", 0, width, depth)));
      await selectAllInTerrainMode();
      await openEdit();

      await expect.element(field("Size")).toHaveTextContent(size);
      await expect.element(field("Shape")).toHaveTextContent("Ordinary");
      await expect.element(field("Outline")).toHaveTextContent("Oval");
      for (const text of messages) {
        await expect.element(dialog().getByText(text, { exact: true })).toBeVisible();
      }
      if (messages.length > 0) {
        await expect.element(dialogButton("Save")).toBeDisabled();
      } else {
        await expect.element(dialogButton("Save")).toBeEnabled();
      }
    });
  }

  it("[pack.terrain-edit] Save without a change applies nothing, and a Large Edge choice resizes the wood to a half oval", async () => {
    const only = wood("WooDAAq8_Pw3rTz-k7Ld5", 0, 141, 119);
    await show(triumphWithPieces(only));
    await selectAllInTerrainMode();
    await openEdit();
    await userEvent.click(dialogButton("Save"));
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(applied).toEqual([]);

    await openEdit();
    await userEvent.click(field("Shape"));
    await userEvent.click(page.getByRole("option", { name: "Edge", exact: true }));
    await expect.element(field("Depth")).toHaveValue("3.0");
    await expect.element(field("Outline")).not.toBeInTheDocument();
    await userEvent.click(dialogButton("Save"));

    await expect.poll(() => applied).toHaveLength(1);
    expect(piece(only.id)?.size).toEqual({
      type: "area",
      outline: "half-oval",
      width: 180,
      depth: 60,
    });
  });

  it("[pack.terrain] a pond in a Triumph! game is edited with today's fields", async () => {
    await show(triumphWithPieces(POND));
    await selectAllInTerrainMode();
    await openEdit();

    await expect.element(field("Outline")).toHaveTextContent("Oval");
    await expect.element(field("Width")).toHaveValue("10.0");
    expect(dialog().getByLabelText("Size").elements()).toHaveLength(0);
    expect(dialog().getByLabelText("Shape").elements()).toHaveLength(0);
  });
});
