import { describe, expect, it } from "vitest";
import { PointSchema, tableCorners } from "../src/model/geometry.ts";

describe("table coordinates", () => {
  it("[state.coords#corners] puts a 1829 × 1219 mm table's corners at ±914.5, ±609.5", () => {
    expect(tableCorners({ width: 1829, depth: 1219 })).toEqual([
      { x: -914.5, y: -609.5 },
      { x: 914.5, y: -609.5 },
      { x: 914.5, y: 609.5 },
      { x: -914.5, y: 609.5 },
    ]);
  });

  it("stores positions as whole millimetres only", () => {
    expect(PointSchema.safeParse({ x: 12, y: -3 }).success).toBe(true);
    expect(PointSchema.safeParse({ x: 12.5, y: 0 }).success).toBe(false);
  });
});
