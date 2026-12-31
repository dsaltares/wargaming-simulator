import type { Command } from "@wargaming/core/commands/command.ts";
import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { type AreaFormFields, readTerrainForm, terrainFormDefaults } from "#/logic/terrain-form.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { addTerrainAtFocus, type NewTerrain } from "#/shell/add-terrain.ts";

const NEW_ID = "NewPieceAq8_Pw3rTz-k7";
const MARSH: NewTerrain = {
  kind: "marsh",
  size: { type: "area", outline: "half-oval", width: 240, depth: 100 },
};

function counter(prefix: string): () => string {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

function setUp(game: GameState, focus: { x: number; y: number }) {
  const store = createGameStore(game);
  const commands: Command[] = [];
  const recording: GameStore = {
    ...store,
    dispatch(command) {
      commands.push(command);
      return store.dispatch(command);
    },
  };
  const camera = createCameraStore({ focus, distance: 1000, yaw: 0, pitch: 20 });
  const terrain = createTerrainStore();
  const add = (chosen: NewTerrain) =>
    addTerrainAtFocus({ store: recording, camera, terrain }, chosen, () => NEW_ID);
  return { store, commands, terrain, add };
}

const triumphGame = () => newGameFor(PACKS.triumph, counter("old"));

describe("adding an edge piece at the focus", () => {
  it("[gallery.place-edge#far] a half oval Marsh with the focus at (-300, 290) is added at (-300, 270) facing 1800", () => {
    const { store, commands, terrain, add } = setUp(triumphGame(), { x: -300, y: 290 });

    add(MARSH);

    const piece = {
      id: NEW_ID,
      kind: "marsh",
      position: { x: -300, y: 270 },
      facing: 1800,
      size: MARSH.size,
    };
    expect(commands).toEqual([{ type: "terrain.add", args: { piece } }]);
    expect(store.getState().terrain).toEqual([piece]);
    expect(terrain.getState().selection).toEqual([NEW_ID]);
  });

  it("[gallery.place-edge#corner] a half oval Marsh with the focus at (-470, 250) is added at (-430, 200) facing 900", () => {
    const { store, commands, add } = setUp(triumphGame(), { x: -470, y: 250 });

    add(MARSH);

    expect(commands).toHaveLength(1);
    expect(store.getState().terrain[0]).toMatchObject({
      position: { x: -430, y: 200 },
      facing: 900,
    });
  });

  it("[gallery.coast] a coast on the right edge of a Triumph! table is 640 mm wide at (450, 0) facing 2700", () => {
    const { store, commands, terrain, add } = setUp(triumphGame(), { x: -300, y: 0 });

    add({ kind: "coast", size: { type: "coast", edge: "right", depth: 60 } });

    expect(commands).toHaveLength(1);
    expect(store.getState().terrain).toEqual([
      {
        id: NEW_ID,
        kind: "coast",
        position: { x: 450, y: 0 },
        facing: 2700,
        size: { type: "area", outline: "shore", width: 640, depth: 60 },
      },
    ]);
    expect(terrain.getState().selection).toEqual([NEW_ID]);
  });

  it("[gallery.place] a piece without a flat side still goes at the rounded focus, facing 0", () => {
    const { store, add } = setUp(triumphGame(), { x: 100.4, y: -50.6 });

    add({ kind: "marsh", size: { type: "area", outline: "oval", width: 240, depth: 100 } });

    expect(store.getState().terrain[0]).toMatchObject({ position: { x: 100, y: -51 }, facing: 0 });
  });

  it("[gallery.place#off-table] a watchtower added with the focus off the table goes to (914, 609)", () => {
    const { store, commands, add } = setUp(createNewGame(), { x: 1200, y: 700 });

    add({ kind: "watchtower", size: { type: "model" } });

    expect(commands).toHaveLength(1);
    expect(store.getState().terrain[0]).toMatchObject({
      kind: "watchtower",
      position: { x: 914, y: 609 },
    });
  });

  it("[gallery.area#hill] a Hill opens at Oval, 12.0 × 8.0 × 1.5 in and, 18 in wide, is added and selected", () => {
    const { store, commands, terrain, add } = setUp(createNewGame(), { x: 0, y: 0 });
    const fields = terrainFormDefaults("hill", "in") as AreaFormFields;
    expect(fields).toEqual({
      type: "area",
      outline: "oval",
      width: "12.0",
      depth: "8.0",
      height: "1.5",
    });

    const { size } = readTerrainForm({ ...fields, width: "18" }, "in");
    if (size?.type !== "area") {
      throw new Error("expected an area");
    }
    add({ kind: "hill", size });

    expect(commands).toHaveLength(1);
    expect(store.getState().terrain).toEqual([
      {
        id: NEW_ID,
        kind: "hill",
        position: { x: 0, y: 0 },
        facing: 0,
        size: { type: "area", outline: "oval", width: 457, depth: 203, height: 38 },
      },
    ]);
    expect(terrain.getState().selection).toEqual([NEW_ID]);
  });
});
