import { itemAt } from "@wargaming/core/lists.ts";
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

/** The point of the closed polygon nearest to `point`. */
function nearestOn(polygon: readonly PlanePoint[], point: PlanePoint): PlanePoint {
  let nearest = point;
  let best = Number.POSITIVE_INFINITY;
  polygon.forEach((from, i) => {
    const to = itemAt(polygon, (i + 1) % polygon.length);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const span = dx * dx + dy * dy;
    const t = span === 0 ? 0 : ((point.x - from.x) * dx + (point.y - from.y) * dy) / span;
    const along = Math.min(1, Math.max(0, t));
    const candidate = { x: from.x + dx * along, y: from.y + dy * along };
    const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y);
    if (distance < best) {
      best = distance;
      nearest = candidate;
    }
  });
  return nearest;
}

// req: ground.height, terrain.looks
/** Finds a grid point's vertex on the hill: its point on the table and its height. */
function hillVertices(piece: TerrainPiece, place: Place) {
  const inset = flatSideOf(piece) ? FLAT_SIDE_INSET : 0;
  const outline = piece.size.type === "area" ? outlinePolygon(piece.size) : [];
  return (local: PlanePoint, row: number) => {
    const sample = row === 0 ? { x: local.x, y: local.y + inset } : local;
    const height = groundHeight([piece], place(sample));
    return { point: place(height === 0 ? nearestOn(outline, local) : local), height };
  };
}

// req: terrain.render, ground.height, terrain.looks
/**
 * Each grid vertex, turned to the table, at the hill's own height; with a flat side, the first
 * row lies on it. A vertex at 0 moves onto the outline, so the hill's foot follows the outline
 * rather than the grid's steps, which a steep hill's rock would show.
 */
function gridVertices(piece: TerrainPiece, grid: Grid, place: Place, table: TableSize): Vertices {
  const vertices: Vertices = { positions: [], uvs: [], heights: [] };
  const vertexAt = hillVertices(piece, place);
  for (let row = 0; row <= grid.rows; row += 1) {
    for (let column = 0; column <= grid.columns; column += 1) {
      const { point, height } = vertexAt(gridPoint(grid, column, row), row);
      pushVertex(vertices, point, height, table);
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
    pushVertex(vertices, point, itemAt(vertices.heights, column), table);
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

type Triangles = { top: number[]; sides: number[] };

// req: terrain.render, terrain.looks
/**
 * Two triangles per cell, facing up: on the top when all three vertices are at the hill's
 * height, else on its sides; those whose three vertices are all at 0 are dropped.
 */
function gridTriangles({ columns, rows }: Grid, heights: readonly number[], top: number) {
  const triangles: Triangles = { top: [], sides: [] };
  const keep = (a: number, b: number, c: number) => {
    const at = [a, b, c].map((vertex) => heights[vertex]);
    if (at.every((height) => height === top)) {
      triangles.top.push(a, b, c);
    } else if (at.some((height) => height !== 0)) {
      triangles.sides.push(a, b, c);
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
  return triangles;
}

export const HILL_TOP_GROUP = 0;
export const HILL_SIDES_GROUP = 1;

// req: terrain.render, ground.height, terrain.looks
/**
 * The hill as a heightfield over its outline's bounding box, the grid turned with the piece so a
 * flat side is cut straight, in table coordinates (Three axes). Its first group is the flat top,
 * its second the sides and the cut.
 */
export function hillGeometry(piece: TerrainPiece, table: TableSize): BufferGeometry {
  const { size } = piece;
  const grid = gridOver(size.type === "area" ? outlinePolygon(size) : []);
  const place = placer(piece);
  const vertices = gridVertices(piece, grid, place, table);
  const top = size.type === "area" ? (size.height ?? 0) : 0;
  const triangles = gridTriangles(grid, vertices.heights, top);
  if (flatSideOf(piece)) {
    triangles.sides.push(...flatSideFace(grid, place, vertices, table));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices.positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(vertices.uvs, 2));
  geometry.setIndex([...triangles.top, ...triangles.sides]);
  geometry.addGroup(0, triangles.top.length, HILL_TOP_GROUP);
  geometry.addGroup(triangles.top.length, triangles.sides.length, HILL_SIDES_GROUP);
  geometry.computeVertexNormals();
  return geometry;
}
