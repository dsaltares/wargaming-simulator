import type { Footprint } from "./footprint.ts";
import type { PlanePoint } from "./geometry.ts";
import { add, dot, scale, sub, unit, type Vector } from "./vector.ts";

/** The shape's farthest point along a direction. */
export type Support = (direction: Vector) => Vector;

// req: state.overlap
// req: state.distance
/** The support of the footprint shrunk by `slack` mm (0 for the footprint itself). */
export function support(shape: Footprint, slack: number): Support {
  switch (shape.kind) {
    case "polygon":
      return polygonSupport(shrinkPolygon(shape.points, slack));
    case "circle":
      return circleSupport(shape.centre, shape.r - slack);
    case "ellipse":
      return ellipseSupport({ ...shape, a: shape.a - slack, b: shape.b - slack });
  }
}

/** Moves each corner `slack` mm inward along the bisector of its angle. */
function shrinkPolygon(points: readonly PlanePoint[], slack: number): PlanePoint[] {
  return points.map((point, i) => {
    const previous = points[(i + points.length - 1) % points.length] ?? point;
    const next = points[(i + 1) % points.length] ?? point;
    const inward = unit(add(unit(sub(previous, point)), unit(sub(next, point))));
    return add(point, scale(inward, slack));
  });
}

function polygonSupport(points: readonly PlanePoint[]): Support {
  return (d) =>
    points.reduce((best, point) => (dot(point, d) > dot(best, d) ? point : best), points[0] ?? d);
}

function circleSupport(centre: PlanePoint, r: number): Support {
  return (d) => add(centre, scale(unit(d), r));
}

type Ellipse = Extract<Footprint, { kind: "ellipse" }>;

/** The ellipse's farthest point along d: in local axes (a²·du, b²·dv) / √(a²·du² + b²·dv²). */
function ellipseSupport({ centre, a, b, cos, sin }: Ellipse): Support {
  return (d) => {
    const du = d.x * cos - d.y * sin;
    const dv = d.x * sin + d.y * cos;
    const length = Math.sqrt(a * a * du * du + b * b * dv * dv);
    if (length === 0) {
      return centre;
    }
    const u = (a * a * du) / length;
    const v = (b * b * dv) / length;
    return { x: centre.x + u * cos + v * sin, y: centre.y - u * sin + v * cos };
  };
}
