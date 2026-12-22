import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { terrainLabel } from "#/logic/terrain-label.ts";

const WATCHTOWER: TerrainPiece = {
  id: "watchtower-0000000000",
  kind: "watchtower",
  position: { x: 120, y: -40 },
  facing: 0,
  size: { type: "model" },
};

describe("terrainLabel", () => {
  it("[terrain-label.hover#watchtower] reads the name and category over the piece's position", () => {
    const state = { ...tableWith(), terrain: [WATCHTOWER] };

    expect(terrainLabel(state, WATCHTOWER.id)).toEqual({
      text: "Watchtower · Building",
      at: { x: 120, y: -40 },
    });
  });

  it("[terrain-label.hover#watchtower] is null with no piece under the pointer or a piece that is gone", () => {
    const state = { ...tableWith(), terrain: [WATCHTOWER] };

    expect(terrainLabel(state, null)).toBeNull();
    expect(terrainLabel(tableWith(), WATCHTOWER.id)).toBeNull();
  });

  it("[pack.terrain#label] reads Triumph!'s name and type for its hill and the Generic ones for a pond", () => {
    const hill: TerrainPiece = {
      id: "hill-00000000000000000",
      kind: "hill",
      position: { x: 0, y: 0 },
      facing: 0,
      size: { type: "area", outline: "oval", width: 240, depth: 160, height: 20 },
    };
    const pond: TerrainPiece = {
      id: "pond-00000000000000000",
      kind: "pond",
      position: { x: 200, y: 0 },
      facing: 0,
      size: { type: "area", outline: "oval", width: 200, depth: 150 },
    };
    const generic: GameState = { ...tableWith(), terrain: [hill, pond] };
    const triumph: GameState = { ...generic, game: "triumph" };

    expect(terrainLabel(triumph, hill.id)?.text).toBe("Gentle hill · Open");
    expect(terrainLabel(triumph, pond.id)?.text).toBe("Pond · Water");
    expect(terrainLabel(generic, hill.id)?.text).toBe("Hill · Hill");
  });
});
