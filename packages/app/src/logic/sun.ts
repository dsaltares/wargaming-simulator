import type { Vec3 } from "./camera.ts";

// req: light.sun
/** Where the sun stands, in degrees: above the horizon, and clockwise from north. */
export const SUN = { elevation: 50, compass: 300 };

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

// req: light.sun
/** The unit direction from the table towards the sun, in Three's axes: y up, core's y is −z. */
export function sunDirection(): Vec3 {
  const elevation = toRadians(SUN.elevation);
  const compass = toRadians(SUN.compass);
  const across = Math.cos(elevation);
  return {
    x: across * Math.sin(compass),
    y: Math.sin(elevation),
    z: -across * Math.cos(compass),
  };
}
