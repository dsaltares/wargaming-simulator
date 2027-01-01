import { createGameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import {
  addPathPoint,
  finishPathDraw,
  type PathDraw,
  removeLastPathPoint,
  startPathDraw,
} from "#/logic/path-draw.ts";
import { addDrawnPoint, createTerrainStore, finishDrawing } from "#/renderer/terrain-store.ts";

const TABLE: Table = { width: 1829, depth: 1219, mat: "grass" };

function clicked(draw: PathDraw, ...points: PlanePoint[]): PathDraw {
  return points.reduce((next, point) => addPathPoint(next, point, TABLE), draw);
}

describe("path-draw reducers", () => {
  it("[path-draw.points#backspace] clicks at (-300, 0), (-298, 3), (0, 100), (300, 0) and Backspace leave (-300, 0) and (0, 100)", () => {
    const draw = clicked(
      startPathDraw("river", 102),
      { x: -300, y: 0 },
      { x: -298, y: 3 },
      { x: 0, y: 100 },
      { x: 300, y: 0 },
    );

    expect(removeLastPathPoint(draw).points).toEqual([
      { x: -300, y: 0 },
      { x: 0, y: 100 },
    ]);
  });

  it("[path-draw.points] a point is rounded to whole mm and moved onto the table", () => {
    const draw = clicked(startPathDraw("road", 51), { x: 10.4, y: -20.6 }, { x: 2000, y: -900 });

    expect(draw.points).toEqual([
      { x: 10, y: -21 },
      { x: 914, y: -609 },
    ]);
  });

  it("[path-draw.points] a point exactly 5 mm from the last is skipped, one just over is added", () => {
    const draw = clicked(startPathDraw("road", 51), { x: 0, y: 0 }, { x: 3, y: 4 }, { x: 0, y: 6 });

    expect(draw.points).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 6 },
    ]);
  });

  it("[path-draw.points] the path stops at 100 points", () => {
    const many = Array.from({ length: 101 }, (_, i) => ({ x: -900 + i * 10, y: 0 }));

    const draw = clicked(startPathDraw("pipeline", 25), ...many);

    expect(draw.points).toHaveLength(100);
    expect(draw.points.at(-1)).toEqual({ x: 90, y: 0 });
  });

  it("[path-draw.points] removing from an empty path changes nothing", () => {
    const draw = startPathDraw("road", 51);

    expect(removeLastPathPoint(draw)).toBe(draw);
  });

  it("[path-draw.finish#river] (-300, 0), (0, 100), (300, 1) finish at (0, 34) with relative points", () => {
    const draw = clicked(
      startPathDraw("river", 102),
      { x: -300, y: 0 },
      { x: 0, y: 100 },
      { x: 300, y: 1 },
    );

    expect(finishPathDraw(draw)).toEqual({
      position: { x: 0, y: 34 },
      points: [
        { x: -300, y: -34 },
        { x: 0, y: 66 },
        { x: 300, y: -33 },
      ],
    });
  });

  it("[path-draw.finish] fewer than 2 points finish nothing", () => {
    expect(finishPathDraw(startPathDraw("river", 102))).toBeNull();
    expect(finishPathDraw(clicked(startPathDraw("river", 102), { x: 0, y: 0 }))).toBeNull();
  });

  it("[path-draw.finish] finishing one point keeps drawing; with two it adds the path and selects it", () => {
    const store = createGameStore({ ...createNewGame(), terrain: [] });
    const terrain = createTerrainStore({
      mode: true,
      selection: [],
      drawing: startPathDraw("river", 102),
    });
    const id = "RiVeRAq8_Pw3rTz-k7Ld5";

    addDrawnPoint({ terrain, store }, { x: -300, y: 0 });
    finishDrawing({ terrain, store }, () => id);
    expect(store.getHistory().commands).toEqual([]);
    expect(terrain.getState().drawing?.points).toEqual([{ x: -300, y: 0 }]);

    addDrawnPoint({ terrain, store }, { x: 300, y: 0 });
    finishDrawing({ terrain, store }, () => id);
    expect(store.getHistory().commands.map(({ type }) => type)).toEqual(["terrain.add"]);
    expect(store.getState().terrain.map((piece) => piece.id)).toEqual([id]);
    expect(terrain.getState()).toEqual({ mode: true, selection: [id], drawing: null });
  });
});
