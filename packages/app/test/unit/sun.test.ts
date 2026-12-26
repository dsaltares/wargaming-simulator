import { describe, expect, it } from "vitest";
import { sunDirection } from "#/logic/sun.ts";

const DEGREE = 180 / Math.PI;

describe("the sun", () => {
  it("[light.sun#direction] stands 50° above the horizon in compass direction 300°", () => {
    const { x, y, z } = sunDirection();
    const elevation = Math.asin(y) * DEGREE;
    const compass = (Math.atan2(x, -z) * DEGREE + 360) % 360;

    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
    expect(Math.abs(elevation - 50)).toBeLessThanOrEqual(1);
    expect(Math.abs(compass - 300)).toBeLessThanOrEqual(1);
    expect([x < 0, z < 0]).toEqual([true, true]);
  });
});
