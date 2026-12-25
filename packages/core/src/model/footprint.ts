import type { Stand } from "./game-state.ts";
import type { PlanePoint } from "./geometry.ts";
import { cosF, sinF } from "./trig.ts";

export type Footprint =
  | { kind: "polygon"; points: PlanePoint[] }
  | { kind: "circle"; centre: PlanePoint; r: number }
  | { kind: "ellipse"; centre: PlanePoint; a: number; b: number; cos: number; sin: number };

// req: state.footprint
/**
 * The stand's base turned to its facing, in table coordinates. A rect's corners run from the
 * back (v = −depth/2) to the front (v = +depth/2): back-left, back-right, front-right, front-left.
 */
export function footprint(stand: Stand): Footprint {
  const { base, position: centre, facing } = stand;
  const cos = cosF(facing);
  const sin = sinF(facing);
  switch (base.shape) {
    case "rect": {
      const u = base.width / 2;
      const v = base.depth / 2;
      const local: [number, number][] = [
        [-u, -v],
        [u, -v],
        [u, v],
        [-u, v],
      ];
      return {
        kind: "polygon",
        points: local.map(([lu, lv]) => toTable(centre, { cos, sin }, lu, lv)),
      };
    }
    case "round":
      return { kind: "circle", centre, r: base.diameter / 2 };
    case "oval":
      return { kind: "ellipse", centre, a: base.width / 2, b: base.depth / 2, cos, sin };
  }
}

/** Local (u across the front, v toward it) to table coordinates at the given facing. */
function toTable(
  centre: PlanePoint,
  { cos, sin }: { cos: number; sin: number },
  u: number,
  v: number,
): PlanePoint {
  return { x: centre.x + u * cos + v * sin, y: centre.y - u * sin + v * cos };
}
