import type { Command } from "@wargaming/core/commands/command.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import {
  createTerrainStore,
  deleteSelectedPieces,
  followGame,
  selectAllPieces,
  selectPieces,
} from "#/renderer/terrain-store.ts";
import { createAppStore } from "#/shell/app-store.ts";

const A = "HouSEAq8_Pw3rTz-k7Ld5";
const B = "HouSEBq8_Pw3rTz-k7Ld5";
const C = "HouSECq8_Pw3rTz-k7Ld5";

function house(id: string, x: number): TerrainPiece {
  return { id, kind: "house", position: { x, y: 0 }, facing: 0, size: { type: "model" } };
}

function setUp(...selection: string[]) {
  const store = createAppStore({
    ...createNewGame(),
    terrain: [house(A, -300), house(B, 0), house(C, 300)],
  });
  const terrain = createTerrainStore({ mode: true, selection, drawing: null });
  followGame(terrain, store);
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  return { store, terrain, applied };
}

describe("the terrain selection and the game", () => {
  it("[terrain-delete.selected#two] deleting A and C applies one terrain.remove, leaving B and nothing selected", () => {
    const { store, terrain, applied } = setUp(A, C);

    deleteSelectedPieces(terrain, store);

    expect(applied).toEqual([{ type: "terrain.remove", args: { terrainIds: [A, C] } }]);
    expect(store.getState().terrain.map(({ id }) => id)).toEqual([B]);
    expect(terrain.getState().selection).toEqual([]);
  });

  it("[terrain-select.all#all] selects every piece in order, and applies nothing", () => {
    const { store, terrain, applied } = setUp();

    selectAllPieces(terrain, store);

    expect(terrain.getState().selection).toEqual([A, B, C]);
    expect(applied).toEqual([]);
  });

  it("[terrain-mode.switch#off-clears] leaving terrain mode clears the selection, and coming back brings none", () => {
    const { terrain } = setUp();
    const modes = { terrain, selection: { dispatch: () => {} }, measure: { dispatch: () => {} } };
    selectPieces(terrain, { type: "click", pieceId: A, shift: false });
    expect(terrain.getState().selection).toEqual([A]);

    switchTerrainMode(modes, { on: false });
    switchTerrainMode(modes, { on: true });

    expect(terrain.getState()).toEqual({ mode: true, selection: [], drawing: null });
  });
});
