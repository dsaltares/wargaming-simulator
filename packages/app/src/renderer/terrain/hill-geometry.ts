import type { Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { placer } from "@wargaming/core/model/terrain-footprint.ts";
import { hasFlatSide } from "@wargaming/core/model/terrain-kinds.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";
import { BufferGeometry, Float32BufferAttribute } from "three";

// req: terrain.render
// The grid grows coarser past 300 mm so a large hill stays cheap (design, risks).
const FINE_STEP = 5;
const COARSE_STEP = 10;
const FINE_SPAN = 300;
/** A point exactly on the flat side may count as outside the outline, so it is read just inside. */
const FLAT_SIDE_INSET = 0.001;

type TableSize = Pick<Table, "width" | "depth">;
type Grid = { min: PlanePoint; columns: number; rows: number; stepX: number; stepY: number };

/** A grid over the outline's bounding box at facing 0, its lines on the box's edges. */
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
type Place = (local: PlanePoint) => PlanePoint;

// req: terrain.render, mat.render
function pushVertex(vertices: Vertices, point: PlanePoint, height: number, table: TableSize) {
  vertices.positions.push(point.x, height, -point.y);
  vertices.uvs.push(0.5 + point.x / table.width, 0.5 + point.y / table.depth);
  vertices.heights.push(height);
}

// req: terrain.render, ground.height
/**
 * Each grid vertex, turned to the table, at the hill's own height; with a flat side, the first
 * row lies on it.
 */
function gridVertices(piece: TerrainPiece, grid: Grid, place: Place, table: TableSize): Vertices {
  const vertices: Vertices = { positions: [], uvs: [], heights: [] };
  const inset = flatSideOf(piece) ? FLAT_SIDE_INSET : 0;
  for (let row = 0; row <= grid.rows; row += 1) {
    for (let column = 0; column <= grid.columns; column += 1) {
      const local = gridPoint(grid, column, row);
      const sample = row === 0 ? { x: local.x, y: local.y + inset } : local;
      pushVertex(vertices, place(local), groundHeight([piece], place(sample)), table);
    }
  }
  return vertices;
}

// req: ground.height
/**
 * The cut along the flat side: a vertical face from the table up to the first row, facing out,
 * with vertices of its own so its normals stay level.
 */
function flatSideFace(grid: Grid, place: Place, vertices: Vertices, table: TableSize): number[] {
  const first = vertices.heights.length;
  for (let column = 0; column <= grid.columns; column += 1) {
    const point = place(gridPoint(grid, column, 0));
    pushVertex(vertices, point, 0, table);
    pushVertex(vertices, point, vertices.heights[column] as number, table);
  }
  const index: number[] = [];
  for (let column = 0; column < grid.columns; column += 1) {
    if (vertices.heights[column] !== 0 || vertices.heights[column + 1] !== 0) {
      const bottom = first + 2 * column;
      index.push(bottom, bottom + 2, bottom + 3, bottom, bottom + 3, bottom + 1);
    }
  }
  return index;
}

function flatSideOf(piece: TerrainPiece): boolean {
  return piece.size.type === "area" && hasFlatSide(piece.size.outline);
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

// req: terrain.render, ground.height
/**
 * The hill as a heightfield over its outline's bounding box, the grid turned with the piece so a
 * flat side is cut straight, in table coordinates (Three axes).
 */
export function hillGeometry(piece: TerrainPiece, table: TableSize): BufferGeometry {
  const grid = gridOver(piece.size.type === "area" ? outlinePolygon(piece.size) : []);
  const place = placer(piece);
  const vertices = gridVertices(piece, grid, place, table);
  const index = gridTriangles(grid, vertices.heights);
  if (flatSideOf(piece)) {
    index.push(...flatSideFace(grid, place, vertices, table));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices.positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(vertices.uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
