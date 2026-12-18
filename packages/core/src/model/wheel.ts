import { footprint } from "./footprint.ts";
import { axesAt, unitFacing, unitStands } from "./formation.ts";
import type { Stand } from "./game-state.ts";
import type { PlanePoint } from "./geometry.ts";
import { support } from "./support.ts";
import type { Unit } from "./unit.ts";
import { add, dot, neg, scale, type Vector } from "./vector.ts";

export type WheelPivot = "left" | "right";

export type WheelFrame = {
  frontLeft: PlanePoint;
  frontRight: PlanePoint;
  rearLeft: PlanePoint;
  rearRight: PlanePoint;
  width: number;
};

// req: state.wheel-frame
/** The rectangle along F and R around every footprint of the units' stands, unrounded. */
export function wheelFrame(units: readonly Unit[], stands: readonly Stand[]): WheelFrame {
  const [first] = units;
  if (first === undefined) {
    throw new Error("A wheel frame needs at least one unit");
  }
  const members = units.flatMap((unit) => unitStands(unit, stands));
  const { forward, right } = axesAt(unitFacing(first, stands));
  const extent = (direction: Vector) =>
    Math.max(...members.map((stand) => dot(support(footprint(stand), 0)(direction), direction)));
  const front = extent(forward);
  const rear = -extent(neg(forward));
  const left = -extent(neg(right));
  const rightmost = extent(right);
  const corner = (across: number, along: number) =>
    add(scale(right, across), scale(forward, along));
  return {
    frontLeft: corner(left, front),
    frontRight: corner(rightmost, front),
    rearLeft: corner(left, rear),
    rearRight: corner(rightmost, rear),
    width: rightmost - left,
  };
}

// req: state.turn-units
/** The mean of the frame's four corners, unrounded. */
export function wheelFrameCentre(frame: WheelFrame): PlanePoint {
  const { frontLeft, frontRight, rearLeft, rearRight } = frame;
  return {
    x: (frontLeft.x + frontRight.x + rearLeft.x + rearRight.x) / 4,
    y: (frontLeft.y + frontRight.y + rearLeft.y + rearRight.y) / 4,
  };
}
