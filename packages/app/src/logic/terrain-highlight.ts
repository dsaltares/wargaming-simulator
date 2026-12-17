import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TerrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";

// req: terrain-select.highlight
const CAP_STEPS = 16;
/** A sharp bend's corner is pulled in to this many half widths, as a miter limit. */
const MITER_LIMIT = 2;

type Direction = { x: number; y: number };

// req: terrain-select.highlight
/** The footprint's outline as a closed loop: an area's or model's polygon, or a path's ribbon. */
export function footprintOutline(footprint: TerrainFootprint): PlanePoint[] {
  return footprint.kind === "polygon"
    ? [...footprint.points]
    : ribbonOutline(footprint.line, footprint.halfWidth);
}

/** Every point within `halfWidth` of the line: its two sides joined by round end caps. */
function ribbonOutline(line: readonly PlanePoint[], halfWidth: number): PlanePoint[] {
  const directions = segmentDirections(line);
  const offsets = line.map((_, index) => cornerOffset(directions, index, halfWidth));
  const left = line.map((point, index) => shifted(point, offsets[index] as Direction, 1));
  const right = line.map((point, index) => shifted(point, offsets[index] as Direction, -1));
  const first = directions[0] as Direction;
  const last = directions[directions.length - 1] as Direction;
  return [
    ...left,
    ...cap(line[line.length - 1] as PlanePoint, last, halfWidth),
    ...right.reverse(),
    ...cap(line[0] as PlanePoint, { x: -first.x, y: -first.y }, halfWidth),
  ];
}

function segmentDirections(line: readonly PlanePoint[]): Direction[] {
  return line.slice(1).map((point, index) => {
    const previous = line[index] as PlanePoint;
    return unit({ x: point.x - previous.x, y: point.y - previous.y });
  });
}

/** The left offset at a vertex: along the bisector of its segments' normals, as a miter. */
function cornerOffset(directions: readonly Direction[], index: number, halfWidth: number) {
  const before = directions[Math.max(0, index - 1)] as Direction;
  const after = directions[Math.min(directions.length - 1, index)] as Direction;
  const bisector = unit({ x: -(before.y + after.y), y: before.x + after.x });
  const cosine = bisector.x * -before.y + bisector.y * before.x;
  const length = halfWidth / Math.max(cosine, 1 / MITER_LIMIT);
  return { x: bisector.x * length, y: bisector.y * length };
}

/** The half circle past `centre` facing `forward`, from its left side to its right, ends excluded. */
function cap(centre: PlanePoint, forward: Direction, halfWidth: number): PlanePoint[] {
  const normal = { x: -forward.y, y: forward.x };
  const points: PlanePoint[] = [];
  for (let step = 1; step < CAP_STEPS; step += 1) {
    const angle = (step / CAP_STEPS) * Math.PI;
    const along = Math.sin(angle) * halfWidth;
    const across = Math.cos(angle) * halfWidth;
    points.push({
      x: centre.x + normal.x * across + forward.x * along,
      y: centre.y + normal.y * across + forward.y * along,
    });
  }
  return points;
}

function shifted(point: PlanePoint, offset: Direction, side: 1 | -1): PlanePoint {
  return { x: point.x + offset.x * side, y: point.y + offset.y * side };
}

function unit({ x, y }: Direction): Direction {
  const length = Math.hypot(x, y);
  return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}
