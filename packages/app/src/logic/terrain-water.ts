import { itemAt } from "@wargaming/core/lists.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { AreaSize } from "@wargaming/core/model/terrain.ts";
import { outlinePolygon } from "@wargaming/core/model/terrain-outline.ts";

/** The width of the bank between a piece's water and its edge. */
export const BANK = 5;
/** An oasis's pool is its outline at this fraction of its size, on the same centre. */
export const OASIS_POOL = 0.45;

// req: terrain.looks
/** An oasis's pool: its outline at `OASIS_POOL` of its size, centred on the piece. */
export function oasisPool(size: AreaSize): PlanePoint[] {
  const width = size.width * OASIS_POOL;
  return outlinePolygon({ ...size, width, depth: size.depth * OASIS_POOL });
}

/** How far to move a point of the shore back so it lies `BANK` from the shore, slope `dy/dx`. */
function bankBehind(previous: PlanePoint, next: PlanePoint): number {
  const slope = (next.y - previous.y) / (next.x - previous.x);
  return BANK * Math.sqrt(1 + slope * slope);
}

// req: terrain.looks
/**
 * A coast's water: the whole outline up to its flat side and both ends, its shore moved back
 * `BANK` mm so only the shore has a bank.
 */
export function coastWater(size: AreaSize): PlanePoint[] {
  const [left, right, ...shore] = outlinePolygon(size);
  const moved = shore.map((point, i) => {
    const previous = itemAt(shore, Math.max(0, i - 1));
    const next = itemAt(shore, Math.min(shore.length - 1, i + 1));
    return { x: point.x, y: point.y - bankBehind(previous, next) };
  });
  return [left as PlanePoint, right as PlanePoint, ...moved];
}
