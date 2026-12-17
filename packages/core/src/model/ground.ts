import type { PlanePoint } from "./geometry.ts";
import type { TerrainPiece } from "./terrain.ts";
import { areaPolygon, distanceToLine, insidePolygon } from "./terrain-footprint.ts";

export type GroundNormal = { x: number; y: number; z: number };

type HillShape = {
  points: PlanePoint[];
  closed: PlanePoint[];
  min: PlanePoint;
  max: PlanePoint;
  height: number;
  run: number;
};

const NORMAL_HALF_STEP = 0.25;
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
  const edge = distanceToLine(hill.closed, point);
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
    closed: [...points, points[0] as PlanePoint],
    min: { x: Math.min(...xs), y: Math.min(...ys) },
    max: { x: Math.max(...xs), y: Math.max(...ys) },
    height: size.height,
    run: Math.min(1.5 * size.height, 0.25 * Math.min(size.width, size.depth)),
  };
}
