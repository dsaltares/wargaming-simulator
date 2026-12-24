import { createGameStore } from "@wargaming/core/game-store.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { describe, expect, it } from "vitest";
import type { MeasureEvent } from "#/logic/measure.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import type { SelectionEvent } from "#/logic/selection.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";
import { createTerrainStore, TERRAIN_OFF, type TerrainView } from "#/renderer/terrain-store.ts";
import { placeTerrain } from "#/shell/triumph/place-terrain.ts";

const POND: TerrainPiece = {
  id: "PoNDAq8_Pw3rTz-k7Ld5x",
  kind: "pond",
  position: { x: 0, y: 0 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 200, depth: 150 },
};

const LAYOUT: LaidOutPiece[] = [
  {
    kind: "wood",
    position: { x: -200, y: 100 },
    facing: 900,
    size: { type: "area", outline: "blob-1", width: 120, depth: 100 },
  },
  {
    kind: "coast",
    position: { x: 460, y: 0 },
    facing: 2700,
    size: { type: "area", outline: "shore", width: 640, depth: 40 },
  },
];

function stores(view: TerrainView = TERRAIN_OFF) {
  let id = 0;
  const selectionEvents: SelectionEvent[] = [];
  const measureEvents: MeasureEvent[] = [];
  const game = { ...newGameFor(PACKS.triumph, () => `id${String(id++).padStart(19, "0")}`) };
  return {
    store: createGameStore({ ...game, terrain: [POND] }),
    terrain: createTerrainStore(view),
    selection: { dispatch: (event: SelectionEvent) => selectionEvents.push(event) },
    measure: { dispatch: (event: MeasureEvent) => measureEvents.push(event) },
    selectionEvents,
    measureEvents,
  };
}

const newId = () => {
  let next = 0;
  return () => `new${String(next++).padStart(18, "0")}`;
};

describe("placeTerrain", () => {
  it("[tgen.place#one-step] applies one terrain.set with the layout, in order, with new IDs, and turns terrain mode on", () => {
    const placing = stores();

    expect(placeTerrain(placing, LAYOUT, newId())).toBe(true);

    expect(placing.store.getHistory().commands).toEqual([
      {
        type: "terrain.set",
        args: {
          pieces: [
            { ...LAYOUT[0], id: "new000000000000000000" },
            { ...LAYOUT[1], id: "new000000000000000001" },
          ],
        },
      },
    ]);
    expect(placing.terrain.getTerrain()).toEqual({ mode: true, selection: [], drawing: null });
    expect(placing.measureEvents).toEqual([{ type: "off" }]);

    placing.store.undo();
    expect(placing.store.getState().terrain).toEqual([POND]);
  });

  it("[tgen.place#one-step] with terrain mode already on, nothing stays selected", () => {
    const placing = stores({ mode: true, selection: [POND.id], drawing: null });

    placeTerrain(placing, LAYOUT, newId());

    expect(placing.terrain.getTerrain()).toEqual({ mode: true, selection: [], drawing: null });
    expect(placing.selectionEvents).toEqual([{ type: "cleared" }]);
  });
});
