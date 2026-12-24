import { createGameStore } from "@wargaming/core/game-store.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { describe, expect, it } from "vitest";
import type { MeasureEvent } from "#/logic/measure.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import type { SelectionEvent } from "#/logic/selection.ts";
import type { TerrainView } from "#/logic/terrain-mode.ts";
import type { LaidOutPiece } from "#/logic/triumph/terrain-layout.ts";
import { createTerrainStore, TERRAIN_OFF } from "#/renderer/terrain-store.ts";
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

const BATTLE: Battle = { advantage: "b", flankMarches: ["a"], lateCamps: [], step: "first-camp" };
const PLACEMENT = { battle: BATTLE, layout: LAYOUT };

describe("placeTerrain", () => {
  it("[tgen.place#one-step] applies a battle.set and then one terrain.set with the layout, in order, with new IDs, and turns terrain mode off", () => {
    const placing = stores({ mode: true, selection: [POND.id], drawing: null });

    expect(placeTerrain(placing, PLACEMENT, newId())).toBe(true);

    expect(placing.store.getHistory().commands).toEqual([
      { type: "battle.set", args: { battle: BATTLE } },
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
    expect(placing.terrain.getState()).toEqual(TERRAIN_OFF);
    expect(placing.selectionEvents).toEqual([{ type: "cleared" }]);

    placing.store.undo();
    expect(placing.store.getState().terrain).toEqual([POND]);
    expect(placing.store.getState().battle).toEqual(BATTLE);
  });

  it("[tgen.place#one-step] with terrain mode off, it stays off and nothing is selected", () => {
    const placing = stores();

    placeTerrain(placing, PLACEMENT, newId());

    expect(placing.terrain.getState()).toEqual(TERRAIN_OFF);
    expect(placing.selectionEvents).toEqual([{ type: "cleared" }]);
    expect(placing.measureEvents).toEqual([]);
  });

  it("[tgen.deploy#start] replaces a deployment the game already has, and undo brings it back", () => {
    const placing = stores();
    const half = { ...BATTLE, advantage: "a", step: "army" } as const;
    placing.store.dispatch({ type: "battle.set", args: { battle: half } });

    placeTerrain(placing, PLACEMENT, newId());
    expect(placing.store.getState().battle).toEqual(BATTLE);

    placing.store.undo();
    placing.store.undo();
    expect(placing.store.getState().battle).toEqual(half);
  });
});
