import type { PlanePoint } from "./geometry.ts";
import type { AreaSize, TerrainPiece } from "./terrain.ts";
import { areaPolygon, distanceToLine, insidePolygon, placer } from "./terrain-footprint.ts";
import { hasFlatSide } from "./terrain-kinds.ts";
import { outlineEdge } from "./terrain-outline.ts";

export type GroundNormal = { x: number; y: number; z: number };

type HillShape = {
  points: PlanePoint[];
  edge: PlanePoint[];
  min: PlanePoint;
  max: PlanePoint;
  height: number;
  run: number;
};

/** The hill's crest, `from` → `to` with the hill on its left when it lies along a flat side. */
export type HillCrest = { from: PlanePoint; to: PlanePoint; height: number; flatSide: boolean };

const NORMAL_HALF_STEP = 0.25;
const CREST_STEP = 1;
const CREST_BISECTIONS = 30;
const hillShapes = new WeakMap<TerrainPiece, HillShape | null>();

// req: ground.height
/** The highest of 0 and each hill's height at the point. */
export function groundHeight(terrain: readonly TerrainPiece[], point: PlanePoint): number {
  let height = 0;
  for (const piece of terrain) {
    const hill = hillShape(piece);
    if (hill !== null) {
      height = Math.max(height, hillHeight(hill, point));
    }
  }
  return height;
}

// req: ground.height
/** The ground's unit up direction, from central differences 0.5 mm apart. */
export function groundNormal(terrain: readonly TerrainPiece[], point: PlanePoint): GroundNormal {
  const at = (dx: number, dy: number) =>
    groundHeight(terrain, { x: point.x + dx, y: point.y + dy });
  const step = 2 * NORMAL_HALF_STEP;
  const slopeX = (at(NORMAL_HALF_STEP, 0) - at(-NORMAL_HALF_STEP, 0)) / step;
  const slopeY = (at(0, NORMAL_HALF_STEP) - at(0, -NORMAL_HALF_STEP)) / step;
  const length = Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
  return { x: -slopeX / length, y: -slopeY / length, z: 1 / length };
}

function hillHeight(hill: HillShape, point: PlanePoint): number {
  const outsideBox =
    point.x < hill.min.x || point.x > hill.max.x || point.y < hill.min.y || point.y > hill.max.y;
  if (outsideBox || !insidePolygon(hill.points, point)) {
    return 0;
  }
  const edge = distanceToLine(hill.edge, point);
  return hill.height * Math.min(1, edge / hill.run);
}

// Pieces are immutable, so a piece object always has the same shape.
function hillShape(piece: TerrainPiece): HillShape | null {
  const cached = hillShapes.get(piece);
  if (cached !== undefined) {
    return cached;
  }
  const shape = buildHillShape(piece);
  hillShapes.set(piece, shape);
  return shape;
}

function buildHillShape(piece: TerrainPiece): HillShape | null {
  const { size } = piece;
  if (size.type !== "area" || size.height === undefined) {
    return null;
  }
  const points = areaPolygon(piece, size);
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    points,
    edge: outlineEdge(size).map(placer(piece)),
    min: { x: Math.min(...xs), y: Math.min(...ys) },
    max: { x: Math.max(...xs), y: Math.max(...ys) },
    height: size.height,
    run: Math.min(1.5 * size.height, 0.25 * Math.min(size.width, size.depth)),
  };
}

// req: pack.crest
/**
 * Where the hill has its full height along its flat side, or else along the longer of its width
 * and depth through its centre (the width when equal). Null for a piece that isn't a hill.
 */
export function hillCrest(piece: TerrainPiece): HillCrest | null {
  const hill = hillShape(piece);
  const { size } = piece;
  if (hill === null || size.type !== "area") {
    return null;
  }
  const along = crestAxis(size);
  const place = placer(piece);
  const at = (t: number) =>
    place({ x: along.origin.x + along.axis.x * t, y: along.origin.y + along.axis.y * t });
  const atFull = (t: number) => distanceToLine(hill.edge, at(t)) >= hill.run;
  const limit = Math.max(size.width, size.depth);
  return {
    from: at(-fullReach((t) => atFull(-t), limit)),
    to: at(fullReach(atFull, limit)),
    height: hill.height,
    flatSide: hasFlatSide(size.outline),
  };
}

/** The crest's line at facing 0: a point on it and its direction. */
function crestAxis(size: AreaSize): { origin: PlanePoint; axis: PlanePoint } {
  if (hasFlatSide(size.outline)) {
    return { origin: { x: 0, y: -size.depth / 2 }, axis: { x: 1, y: 0 } };
  }
  const axis = size.width >= size.depth ? { x: 1, y: 0 } : { x: 0, y: 1 };
  return { origin: { x: 0, y: 0 }, axis };
}

/** How far from 0 `atFull` holds, stepping out and then bisecting the step where it stops. */
function fullReach(atFull: (t: number) => boolean, limit: number): number {
  let inside = 0;
  let outside = CREST_STEP;
  while (outside < limit && atFull(outside)) {
    inside = outside;
    outside += CREST_STEP;
  }
  for (let i = 0; i < CREST_BISECTIONS; i++) {
    const middle = (inside + outside) / 2;
    if (atFull(middle)) {
      inside = middle;
    } else {
      outside = middle;
    }
  }
  return inside;
}
