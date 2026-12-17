import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import { BufferGeometry, Float32BufferAttribute } from "three";

// req: terrain.render
// The grid grows coarser past 300 mm so a large hill stays cheap (design, risks).
const FINE_STEP = 5;
const COARSE_STEP = 10;
const FINE_SPAN = 300;

type TableSize = Pick<Table, "width" | "depth">;
type Grid = { min: PlanePoint; columns: number; rows: number; stepX: number; stepY: number };

/** A grid over the outline's bounding box, its lines on the box's edges. */
function gridOver(points: readonly PlanePoint[]): Grid {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const min = { x: Math.min(...xs), y: Math.min(...ys) };
  const spanX = Math.max(...xs) - min.x;
  const spanY = Math.max(...ys) - min.y;
  const step = Math.max(spanX, spanY) > FINE_SPAN ? COARSE_STEP : FINE_STEP;
  const columns = Math.max(1, Math.ceil(spanX / step));
  const rows = Math.max(1, Math.ceil(spanY / step));
  return { min, columns, rows, stepX: spanX / columns, stepY: spanY / rows };
}

function gridPoint({ min, stepX, stepY }: Grid, column: number, row: number): PlanePoint {
  return { x: min.x + column * stepX, y: min.y + row * stepY };
}

type Vertices = { positions: number[]; uvs: number[]; heights: number[] };

// req: terrain.render, mat.render
/** Each grid vertex at the hill's own height, with UVs that line up with the table top's. */
function gridVertices(piece: TerrainPiece, grid: Grid, table: TableSize): Vertices {
  const vertices: Vertices = { positions: [], uvs: [], heights: [] };
  for (let row = 0; row <= grid.rows; row += 1) {
    for (let column = 0; column <= grid.columns; column += 1) {
      const point = gridPoint(grid, column, row);
      const height = groundHeight([piece], point);
      vertices.positions.push(point.x, height, -point.y);
      vertices.uvs.push(0.5 + point.x / table.width, 0.5 + point.y / table.depth);
      vertices.heights.push(height);
    }
  }
  return vertices;
}

/** Two triangles per cell, facing up; those whose three vertices are all at 0 are dropped. */
function gridTriangles({ columns, rows }: Grid, heights: readonly number[]): number[] {
  const index: number[] = [];
  const keep = (a: number, b: number, c: number) => {
    if (heights[a] !== 0 || heights[b] !== 0 || heights[c] !== 0) {
      index.push(a, b, c);
    }
  };
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const c = a + columns + 1;
      keep(a, a + 1, c);
      keep(a + 1, c + 1, c);
    }
  }
  return index;
}

// req: terrain.render
/** The hill as a heightfield over its bounding box, in table coordinates (Three axes). */
export function hillGeometry(piece: TerrainPiece, table: TableSize): BufferGeometry {
  const footprint = terrainFootprint(piece);
  const grid = gridOver(footprint.kind === "polygon" ? footprint.points : footprint.line);
  const { positions, uvs, heights } = gridVertices(piece, grid, table);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(gridTriangles(grid, heights));
  geometry.computeVertexNormals();
  return geometry;
}
