import { drawInteger, drawItem, type RandomSource } from "@wargaming/core/dice-draw.ts";
import { closedRing, itemAt, lastOf } from "@wargaming/core/lists.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import {
  distanceToLine,
  insidePolygon,
  terrainFootprint,
} from "@wargaming/core/model/terrain-footprint.ts";
import { cross, sub } from "@wargaming/core/model/vector.ts";
import { boundsOf } from "#/logic/bounds.ts";
import { finishPathDraw, MAX_PATH_POINTS } from "#/logic/path-draw.ts";
import { toWholeMm } from "#/logic/units.ts";
import { TRIUMPH_TERRAIN } from "./terrain.ts";
import type { StreamEnd, TerrainCard } from "./terrain-card-data.ts";
import { boxRect, type CardRect } from "./terrain-cards.ts";

/** A piece already laid, that the stream must keep clear of. */
export type Obstacle = { polygon: PlanePoint[]; bounds: CardRect };
type LaidOutStream = {
  kind: "river";
  position: Point;
  facing: 0;
  size: { type: "path"; width: number; points: Point[] };
};

const GRID_MM = 10;
export const STREAM_WIDTH_MM = toWholeMm(TRIUMPH_TERRAIN.river.width?.min ?? 1, "mu");
const HALF_WIDTH_MM = STREAM_WIDTH_MM / 2;
// Smoothing cuts corners towards the areas, so a route with room to spare fits more often.
const ROUTE_CLEARANCES_MM = [HALF_WIDTH_MM + GRID_MM / 2, HALF_WIDTH_MM];
/** Routes cost more in some cells than others, so two streams wind differently. */
const COST_CELL_MM = 80;
const COST_LEVELS = 4;
const EPSILON = 1e-6;
const STEPS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

type Grid = { minX: number; minY: number; columns: number; rows: number; boxes: CardRect[] };
type Ringed = Obstacle & { ring: PlanePoint[] };
type Segment = readonly [PlanePoint, PlanePoint];

// req: tgen.layout-water
/** A stream from one of the card's sides to the other round the obstacles; null when none fits. */
export function layStream(
  card: TerrainCard,
  obstacles: readonly Obstacle[],
  random: RandomSource,
): LaidOutStream | null {
  const grid = streamGrid(card.stream[0], card.stream[1]);
  const ringed = obstacles.map((other) => ({ ...other, ring: closedRing(other.polygon) }));
  for (const clearance of ROUTE_CLEARANCES_MM) {
    const route = streamRoute(card, grid, freeNodes(grid, ringed, clearance), random);
    if (route !== null) {
      const stream = streamPiece(thinned(route));
      return stream !== null && streamFits(stream, grid.boxes, ringed) ? stream : null;
    }
  }
  return null;
}

/** The cheapest route from a random free point of the first side to one of the second; null if none. */
function streamRoute(
  card: TerrainCard,
  grid: Grid,
  free: readonly boolean[],
  random: RandomSource,
): Point[] | null {
  const [from, to] = card.stream;
  const starts = sideNodes(grid, from).filter((node) => free[node]);
  if (starts.length === 0) {
    return null;
  }
  const start = drawItem(starts, random);
  const previous = cheapestRoutes(grid, free, nodeCosts(grid, random), start);
  const ends = sideNodes(grid, to).filter((node) => previous[node] !== -1);
  if (ends.length === 0) {
    return null;
  }
  return routeTo(previous, drawItem(ends, random)).map((node) => pointOf(grid, node));
}

function streamGrid(from: StreamEnd, to: StreamEnd): Grid {
  const boxes = [boxRect(from.box), boxRect(to.box)];
  const minX = Math.min(...boxes.map((box) => box.minX));
  const minY = Math.min(...boxes.map((box) => box.minY));
  const maxX = Math.max(...boxes.map((box) => box.maxX));
  const maxY = Math.max(...boxes.map((box) => box.maxY));
  const columns = Math.floor((maxX - minX) / GRID_MM) + 1;
  const rows = Math.floor((maxY - minY) / GRID_MM) + 1;
  return { minX, minY, columns, rows, boxes };
}

function pointOf(grid: Grid, node: number): Point {
  return {
    x: grid.minX + (node % grid.columns) * GRID_MM,
    y: grid.minY + Math.floor(node / grid.columns) * GRID_MM,
  };
}

function inBoxes(boxes: readonly CardRect[], { x, y }: PlanePoint): boolean {
  return boxes.some(
    (box) =>
      x >= box.minX - EPSILON &&
      x <= box.maxX + EPSILON &&
      y >= box.minY - EPSILON &&
      y <= box.maxY + EPSILON,
  );
}

function freeNodes(grid: Grid, obstacles: readonly Ringed[], clearance: number): boolean[] {
  const free = Array.from({ length: grid.columns * grid.rows }, (_, node) =>
    inBoxes(grid.boxes, pointOf(grid, node)),
  );
  for (const { polygon, ring, bounds } of obstacles) {
    for (const node of nodesNear(grid, bounds, 0)) {
      free[node] = free[node] === true && !insidePolygon(polygon, pointOf(grid, node));
    }
    for (let i = 1; i < ring.length; i++) {
      const segment = [itemAt(ring, i - 1), itemAt(ring, i)];
      for (const node of nodesNear(grid, boundsOf(segment), clearance)) {
        free[node] =
          free[node] === true && distanceToLine(segment, pointOf(grid, node)) >= clearance;
      }
    }
  }
  return free;
}

/** The grid nodes within the reach of the rectangle. */
function nodesNear(grid: Grid, { minX, minY, maxX, maxY }: CardRect, reach: number): number[] {
  const first = (mm: number, origin: number) =>
    Math.max(0, Math.ceil((mm - reach - origin) / GRID_MM));
  const last = (mm: number, origin: number, count: number) =>
    Math.min(count - 1, Math.floor((mm + reach - origin) / GRID_MM));
  const nodes: number[] = [];
  for (let row = first(minY, grid.minY); row <= last(maxY, grid.minY, grid.rows); row++) {
    for (
      let column = first(minX, grid.minX);
      column <= last(maxX, grid.minX, grid.columns);
      column++
    ) {
      nodes.push(row * grid.columns + column);
    }
  }
  return nodes;
}

/** The grid points on the end's side of its box, short of the box's corners. */
function sideNodes(grid: Grid, { box, side }: StreamEnd): number[] {
  const rect = boxRect(box);
  const along = side === "n" || side === "s";
  const fixed = { n: rect.maxY, s: rect.minY, e: rect.maxX, w: rect.minX }[side];
  const [from, to] = along ? [rect.minX, rect.maxX] : [rect.minY, rect.maxY];
  const nodes: number[] = [];
  for (let at = from + GRID_MM; at < to; at += GRID_MM) {
    const { x, y } = along ? { x: at, y: fixed } : { x: fixed, y: at };
    nodes.push(((y - grid.minY) / GRID_MM) * grid.columns + (x - grid.minX) / GRID_MM);
  }
  return nodes;
}

function nodeCosts(grid: Grid, random: RandomSource): number[] {
  const perCell = COST_CELL_MM / GRID_MM;
  const cellColumns = Math.ceil(grid.columns / perCell);
  const cellRows = Math.ceil(grid.rows / perCell);
  const cells = Array.from(
    { length: cellColumns * cellRows },
    () => 1 + drawInteger(COST_LEVELS, random),
  );
  return Array.from({ length: grid.columns * grid.rows }, (_, node) => {
    const column = Math.floor((node % grid.columns) / perCell);
    const row = Math.floor(Math.floor(node / grid.columns) / perCell);
    return itemAt(cells, row * cellColumns + column);
  });
}

/** Dijkstra from the start over free nodes: each node's previous on its cheapest route, or -1. */
function cheapestRoutes(
  grid: Grid,
  free: readonly boolean[],
  costs: readonly number[],
  start: number,
): number[] {
  const cost = new Array<number>(free.length).fill(Number.POSITIVE_INFINITY);
  const previous = new Array<number>(free.length).fill(-1);
  const queue: NodeQueue = [];
  cost[start] = 0;
  pushNode(queue, start, 0);
  const visitNeighbours = (node: number, reached: number) => {
    for (const [dx, dy, length] of STEPS) {
      const other = neighbour(grid, node, dx, dy);
      if (other === -1 || !free[other]) {
        continue;
      }
      const through = reached + (length * (itemAt(costs, node) + itemAt(costs, other))) / 2;
      if (through < itemAt(cost, other)) {
        cost[other] = through;
        previous[other] = node;
        pushNode(queue, other, through);
      }
    }
  };
  for (let next = popNode(queue); next !== null; next = popNode(queue)) {
    const [node, reached] = next;
    if (reached <= itemAt(cost, node)) {
      visitNeighbours(node, reached);
    }
  }
  return previous;
}

/** The node dx columns and dy rows away, or -1 off the grid. */
function neighbour(grid: Grid, node: number, dx: number, dy: number): number {
  const x = (node % grid.columns) + dx;
  const y = Math.floor(node / grid.columns) + dy;
  return x >= 0 && x < grid.columns && y >= 0 && y < grid.rows ? y * grid.columns + x : -1;
}

/** A binary min-heap of [node, cost]. */
type NodeQueue = [number, number][];

function costAt(queue: NodeQueue, i: number): number {
  return queue[i]?.[1] ?? Number.POSITIVE_INFINITY;
}

function swap(queue: NodeQueue, i: number, j: number): void {
  [queue[i], queue[j]] = [itemAt(queue, j), itemAt(queue, i)];
}

function pushNode(queue: NodeQueue, node: number, cost: number): void {
  queue.push([node, cost]);
  let i = queue.length - 1;
  while (i > 0 && costAt(queue, (i - 1) >> 1) > cost) {
    swap(queue, i, (i - 1) >> 1);
    i = (i - 1) >> 1;
  }
}

function popNode(queue: NodeQueue): [number, number] | null {
  const top = queue[0];
  const last = queue.pop();
  if (top === undefined || last === undefined) {
    return null;
  }
  if (queue.length > 0) {
    queue[0] = last;
    sinkFromTop(queue);
  }
  return top;
}

function sinkFromTop(queue: NodeQueue): void {
  let i = 0;
  for (;;) {
    const smallest = [2 * i + 1, 2 * i + 2].reduce(
      (best, child) => (costAt(queue, child) < costAt(queue, best) ? child : best),
      i,
    );
    if (smallest === i) {
      return;
    }
    swap(queue, i, smallest);
    i = smallest;
  }
}

function routeTo(previous: readonly number[], end: number): number[] {
  const route = [end];
  for (let node = itemAt(previous, end); node !== -1; node = itemAt(previous, node)) {
    route.unshift(node);
  }
  return route;
}

/** The route without points in line with their neighbours, then simplified to 100 points. */
function thinned(route: readonly Point[]): Point[] {
  const corners = route.filter((point, i) => {
    const before = route[i - 1];
    const after = route[i + 1];
    return (
      before === undefined ||
      after === undefined ||
      cross(sub(point, before), sub(after, point)) !== 0
    );
  });
  let tolerance = GRID_MM / 2;
  let points = corners;
  while (points.length > MAX_PATH_POINTS) {
    points = simplified(corners, tolerance);
    tolerance *= 2;
  }
  return points;
}

/** Ramer–Douglas–Peucker: the points that keep the line within the tolerance. */
function simplified(points: readonly Point[], tolerance: number): Point[] {
  const first = itemAt(points, 0);
  const last = lastOf(points);
  let farthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToLine([first, last], itemAt(points, i));
    if (distance > farthest) {
      farthest = distance;
      index = i;
    }
  }
  if (farthest <= tolerance) {
    return [first, last];
  }
  const head = simplified(points.slice(0, index + 1), tolerance);
  return [...head.slice(0, -1), ...simplified(points.slice(index), tolerance)];
}

function streamPiece(route: readonly Point[]): LaidOutStream | null {
  const finished = finishPathDraw({ kind: "river", width: STREAM_WIDTH_MM, points: route });
  if (finished === null) {
    return null;
  }
  const size = { type: "path" as const, width: STREAM_WIDTH_MM, points: finished.points };
  return { kind: "river", position: finished.position, facing: 0, size };
}

// req: tgen.layout-water
/** Whether the smoothed line stays in the boxes and the stream overlaps no obstacle at all. */
function streamFits(
  stream: LaidOutStream,
  boxes: readonly CardRect[],
  obstacles: readonly Ringed[],
): boolean {
  const footprint = terrainFootprint({ id: "stream", ...stream });
  if (footprint.kind !== "path") {
    return false;
  }
  const line = footprint.line;
  return (
    line.every((point) => inBoxes(boxes, point)) &&
    obstacles.every((other) => clearOfLine(line, other))
  );
}

function clearOfLine(line: readonly PlanePoint[], obstacle: Ringed): boolean {
  if (insidePolygon(obstacle.polygon, itemAt(line, 0))) {
    return false;
  }
  for (let i = 1; i < line.length; i++) {
    const segment: Segment = [itemAt(line, i - 1), itemAt(line, i)];
    if (withinReach(segment, obstacle.bounds) && !clearOfSegment(segment, obstacle)) {
      return false;
    }
  }
  return true;
}

function withinReach([p, q]: Segment, bounds: CardRect): boolean {
  return (
    Math.max(p.x, q.x) + HALF_WIDTH_MM > bounds.minX &&
    Math.min(p.x, q.x) - HALF_WIDTH_MM < bounds.maxX &&
    Math.max(p.y, q.y) + HALF_WIDTH_MM > bounds.minY &&
    Math.min(p.y, q.y) - HALF_WIDTH_MM < bounds.maxY
  );
}

function clearOfSegment(segment: Segment, { polygon, ring }: Ringed): boolean {
  return (
    !crossesLine(segment, ring) &&
    segment.every((point) => distanceToLine(ring, point) >= HALF_WIDTH_MM) &&
    polygon.every((point) => distanceToLine(segment, point) >= HALF_WIDTH_MM)
  );
}

function crossesLine([p, q]: Segment, line: readonly PlanePoint[]): boolean {
  for (let i = 1; i < line.length; i++) {
    if (segmentsCross(p, q, itemAt(line, i - 1), itemAt(line, i))) {
      return true;
    }
  }
  return false;
}

function segmentsCross(p: PlanePoint, q: PlanePoint, r: PlanePoint, s: PlanePoint): boolean {
  const side = (a: PlanePoint, b: PlanePoint, c: PlanePoint) =>
    Math.sign(cross(sub(b, a), sub(c, a)));
  return side(p, q, r) !== side(p, q, s) && side(r, s, p) !== side(r, s, q);
}
