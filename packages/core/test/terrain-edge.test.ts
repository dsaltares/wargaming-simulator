import { describe, expect, it } from "vitest";
import type { Table } from "#/model/game-state.ts";
import type { AreaSize, TerrainPiece } from "#/model/terrain.ts";
import { EDGE_FACINGS, edgePose, TABLE_EDGES } from "#/model/terrain-edge.ts";
import { areaPolygon } from "#/model/terrain-footprint.ts";

const TABLE: Table = { width: 960, depth: 640, mat: "grass" };

describe("edgePose", () => {
  it("[terrain.edge-place#four] lies on the middle of the near, left, far and right edges", () => {
    const size = { depth: 100 };

    expect(TABLE_EDGES.map((edge) => edgePose(TABLE, edge, size, 0))).toEqual([
      { position: { x: 0, y: -270 }, facing: 0 },
      { position: { x: -430, y: 0 }, facing: 900 },
      { position: { x: 0, y: 270 }, facing: 1800 },
      { position: { x: 430, y: 0 }, facing: 2700 },
    ]);
  });

  it("[terrain.edge-place#odd] rounds half millimetres towards the edge", () => {
    const size = { depth: 65 };

    expect(edgePose(TABLE, "near", size, 0)).toEqual({ position: { x: 0, y: -288 }, facing: 0 });
    expect(edgePose(TABLE, "right", size, 0)).toEqual({
      position: { x: 448, y: 0 },
      facing: 2700,
    });
  });

  it("puts the centre at `along` on the edge", () => {
    expect(edgePose(TABLE, "far", { depth: 100 }, -300).position).toEqual({ x: -300, y: 270 });
    expect(edgePose(TABLE, "left", { depth: 100 }, 200).position).toEqual({ x: -430, y: 200 });
  });

  it.each(TABLE_EDGES)(
    "[terrain.edge-place] lays the flat side on the %s edge, at most 0.5 mm past it",
    (edge) => {
      for (const depth of [20, 65, 99, 100, 101]) {
        const size: AreaSize = { type: "area", outline: "half-oval", width: 180, depth };
        const pose = edgePose(TABLE, edge, size, 10);
        const piece: TerrainPiece = { id: "AAAAAAAAAAAAAAAAAAAAA", kind: "wood", ...pose, size };
        const beyond = Math.max(...areaPolygon(piece, size).map((point) => pastEdge(edge, point)));

        expect(beyond).toBeGreaterThanOrEqual(-1e-6);
        expect(beyond).toBeLessThanOrEqual(0.5 + 1e-6);
      }
    },
  );

  it("names a facing for each edge", () => {
    expect(EDGE_FACINGS).toEqual({ near: 0, left: 900, far: 1800, right: 2700 });
  });
});

function pastEdge(edge: (typeof TABLE_EDGES)[number], { x, y }: { x: number; y: number }): number {
  switch (edge) {
    case "near":
      return -TABLE.depth / 2 - y;
    case "far":
      return y - TABLE.depth / 2;
    case "left":
      return -TABLE.width / 2 - x;
    case "right":
      return x - TABLE.width / 2;
  }
}
