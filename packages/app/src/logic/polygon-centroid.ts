import { itemAt } from "@wargaming/core/lists.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";

// req: deploy.render
/** The polygon's area centroid by the shoelace formula; the vertices' mean if it has no area. */
export function polygonCentroid(outline: readonly PlanePoint[]): PlanePoint {
  let twiceArea = 0;
  let x = 0;
  let y = 0;
  outline.forEach((p, i) => {
    const q = itemAt(outline, (i + 1) % outline.length);
    const cross = p.x * q.y - q.x * p.y;
    twiceArea += cross;
    x += (p.x + q.x) * cross;
    y += (p.y + q.y) * cross;
  });
  if (twiceArea === 0) {
    const count = outline.length || 1;
    return {
      x: outline.reduce((sum, p) => sum + p.x, 0) / count,
      y: outline.reduce((sum, p) => sum + p.y, 0) / count,
    };
  }
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}
