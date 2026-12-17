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
});
