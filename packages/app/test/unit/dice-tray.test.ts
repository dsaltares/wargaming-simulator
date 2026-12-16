import type { Die } from "@wargaming/core/model/dice.ts";
import { describe, expect, it } from "vitest";
import type { Vec2, Vec3 } from "#/logic/camera.ts";
import { faceSlot } from "#/logic/dice-faces.ts";
import { cellCentre, type DiePose, restPose, trayRect } from "#/logic/dice-tray.ts";
import { dot, rotate } from "#/logic/quaternion.ts";

const TABLE = { width: 1829, depth: 1219 };
const UP: Vec3 = { x: 0, y: 0, z: 1 };
const DIE_AXES: Vec3[] = [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
];
const CORNERS: Vec3[] = [-8, 8].flatMap((x) =>
  [-8, 8].flatMap((y) => [-8, 8].map((z) => ({ x, y, z }))),
);

const degrees = (radians: number) => (radians * 180) / Math.PI;

function angleUp(pose: DiePose, die: Die): number {
  const normal = rotate(pose.rotation, faceSlot(die.face).normal);
  return degrees(Math.acos(Math.min(1, dot(normal, UP))));
}

function footprint(pose: DiePose): { corners: Vec2[]; axes: Vec2[] } {
  const corners = CORNERS.map((corner) => {
    const turned = rotate(pose.rotation, corner);
    return { x: pose.position.x + turned.x, y: pose.position.y + turned.y };
  });
  const axes = DIE_AXES.map((axis) => rotate(pose.rotation, axis))
    .filter((axis) => Math.abs(axis.z) < 0.5)
    .map(({ x, y }) => ({ x, y }));
  return { corners, axes };
}

function separated(a: DiePose, b: DiePose): boolean {
  const fa = footprint(a);
  const fb = footprint(b);
  return [...fa.axes, ...fb.axes].some((axis) => {
    const project = (corners: Vec2[]) => corners.map((c) => c.x * axis.x + c.y * axis.y);
    const pa = project(fa.corners);
    const pb = project(fb.corners);
    return Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa);
  });
}

function rollOf(dice: Die[]): DiePose[] {
  return dice.map((die, i) => restPose(TABLE, i, die));
}

describe("dice tray", () => {
  it("is 300 × 200 mm, centred 130 mm south of the table's south edge", () => {
    expect(trayRect(TABLE)).toEqual({ centre: { x: 0, y: -739.5 }, width: 300, depth: 200 });
  });

  it("lays cells 28 mm apart from (−126, +56), ten to a row, going south", () => {
    expect(cellCentre(TABLE, 0)).toEqual({ x: -126, y: -683.5 });
    expect(cellCentre(TABLE, 9)).toEqual({ x: 126, y: -683.5 });
    expect(cellCentre(TABLE, 10)).toEqual({ x: -126, y: -711.5 });
    expect(cellCentre(TABLE, 49)).toEqual({ x: 126, y: -795.5 });
  });

  it("[dice.tray#rest] puts die:11 of twelve D6s near (−98, −711.5) with face 5 up, no overlaps", () => {
    const dice: Die[] = Array.from({ length: 12 }, (_, i) => ({
      kind: "d6",
      face: i === 11 ? 5 : (((i % 6) + 1) as Die["face"]),
    }));
    const poses = rollOf(dice);
    const eleven = poses[11];
    const lastDie = dice[11];
    if (!eleven || !lastDie) {
      throw new Error("missing die:11");
    }
    expect(Math.hypot(eleven.position.x + 98, eleven.position.y + 711.5)).toBeLessThanOrEqual(2);
    expect(angleUp(eleven, lastDie)).toBeLessThan(0.1);
    poses.forEach((a, i) => {
      for (const b of poses.slice(i + 1)) {
        expect(separated(a, b)).toBe(true);
      }
    });
  });

  it("[dice.tray#scatter] points a Scatter face 2 arrow at a bearing of 135°", () => {
    const die: Die = { kind: "scatter", face: 2, heading: 1350 };
    const pose = restPose(TABLE, 0, die);
    expect(angleUp(pose, die)).toBeLessThan(0.1);
    const arrow = rotate(pose.rotation, faceSlot(2).up);
    const bearing = (degrees(Math.atan2(arrow.x, arrow.y)) + 360) % 360;
    expect(Math.abs(bearing - 135)).toBeLessThan(0.1);
  });

  it("points every Scatter face's arrow along its heading", () => {
    for (const face of [1, 2, 3, 4, 5, 6] as const) {
      for (const heading of [0, 900, 1800, 2700, 3599, 457]) {
        const die: Die = { kind: "scatter", face, heading };
        const pose = restPose(TABLE, face, die);
        const arrow = rotate(pose.rotation, faceSlot(face).up);
        const bearing = (degrees(Math.atan2(arrow.x, arrow.y)) + 360) % 360;
        expect(Math.abs(((bearing - heading / 10 + 540) % 360) - 180)).toBeLessThan(0.1);
        expect(angleUp(pose, die)).toBeLessThan(0.1);
      }
    }
  });

  it("rests 50 dice of every face, each face up, within 2 mm of its cell, 8 mm up, never overlapping", () => {
    const kinds = ["d6", "d3", "artillery"] as const;
    const dice: Die[] = Array.from({ length: 50 }, (_, i) => {
      const face = ((i % 6) + 1) as Die["face"];
      return i % 4 === 3
        ? { kind: "scatter", face, heading: (i * 397) % 3600 }
        : { kind: kinds[i % 4] ?? "d6", face };
    });
    const poses = rollOf(dice);
    poses.forEach((pose, i) => {
      const die = dice[i];
      if (!die) {
        throw new Error(`missing die ${i}`);
      }
      const cell = cellCentre(TABLE, i);
      expect(Math.hypot(pose.position.x - cell.x, pose.position.y - cell.y)).toBeLessThanOrEqual(2);
      expect(pose.position.z).toBe(8);
      expect(angleUp(pose, die)).toBeLessThan(0.1);
      const { x, y, z, w } = pose.rotation;
      expect(Math.hypot(x, y, z, w)).toBeCloseTo(1, 10);
      for (const other of poses.slice(i + 1)) {
        expect(separated(pose, other)).toBe(true);
      }
    });
  });

  it("yaws non-Scatter dice by ((i × 7) mod 31 − 15)°", () => {
    const pose = restPose(TABLE, 3, { kind: "d6", face: 1 });
    const north = rotate(pose.rotation, { x: 0, y: 1, z: 0 });
    expect(degrees(Math.atan2(-north.x, north.y))).toBeCloseTo(6, 6);
  });

  it("gives the same pose for the same die and index", () => {
    const die: Die = { kind: "d3", face: 4 };
    expect(restPose(TABLE, 17, die)).toEqual(restPose(TABLE, 17, die));
  });
});
