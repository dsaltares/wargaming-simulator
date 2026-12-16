import { describe, expect, it } from "vitest";
import { DIE_FACES, faceSlot } from "#/logic/dice-faces.ts";
import { cross, dot } from "#/logic/quaternion.ts";

const length = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

describe("die faces", () => {
  it("puts opposite faces on opposite sides, summing to 7", () => {
    DIE_FACES.forEach((slot, i) => {
      const opposite = DIE_FACES.findIndex((other) => dot(other.normal, slot.normal) < -0.99);
      expect(opposite + 1).toBe(7 - (i + 1));
    });
  });

  it("lays out 1, 2 and 3 counter-clockwise around their corner (right-handed)", () => {
    const [one, two, three] = DIE_FACES.map((slot) => slot.normal);
    if (!one || !two || !three) {
      throw new Error("missing faces");
    }
    expect(dot(cross(one, two), three)).toBeGreaterThan(0);
  });

  it("has a unit outward normal along a distinct axis for each face", () => {
    const axes = new Set(DIE_FACES.map(({ normal }) => `${normal.x},${normal.y},${normal.z}`));
    expect(axes.size).toBe(6);
    for (const { normal } of DIE_FACES) {
      expect(length(normal)).toBeCloseTo(1);
      expect([normal.x, normal.y, normal.z].filter((c) => c !== 0)).toHaveLength(1);
    }
  });

  it("has a unit up vector lying in each face", () => {
    for (const { normal, up } of DIE_FACES) {
      expect(length(up)).toBeCloseTo(1);
      expect(dot(normal, up)).toBeCloseTo(0);
    }
  });

  it("shows every side face upright when resting on face 6", () => {
    for (const face of [2, 3, 4, 5] as const) {
      expect(faceSlot(face).up).toEqual({ x: 0, y: 0, z: 1 });
    }
  });

  it("looks up faces 1 to 6", () => {
    expect(faceSlot(1)).toBe(DIE_FACES[0]);
    expect(faceSlot(6)).toBe(DIE_FACES[5]);
  });
});
