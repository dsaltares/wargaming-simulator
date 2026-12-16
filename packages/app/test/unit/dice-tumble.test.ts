import type { Die } from "@wargaming/core/model/dice.ts";
import { describe, expect, it } from "vitest";
import type { Vec3 } from "#/logic/camera.ts";
import { faceSlot } from "#/logic/dice-faces.ts";
import { type DiePose, restPose } from "#/logic/dice-tray.ts";
import { tumblePose } from "#/logic/dice-tumble.ts";
import { dot, type Quaternion, rotate } from "#/logic/quaternion.ts";

const TABLE = { width: 1829, depth: 1219 };
const UP: Vec3 = { x: 0, y: 0, z: 1 };
const FRAME_MS = 16;
const SEEDS = [0, 1, 7, 12, 4294967295, 123456789];

const degrees = (radians: number) => (radians * 180) / Math.PI;

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleBetween(a: Quaternion, b: Quaternion): number {
  const cosHalf = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w);
  return degrees(2 * Math.acos(Math.min(1, cosHalf)));
}

function frames(untilMs: number): number[] {
  return Array.from({ length: Math.ceil(untilMs / FRAME_MS) + 1 }, (_, k) => k * FRAME_MS);
}

describe("dice tumble", () => {
  const four: Die = { kind: "d6", face: 4 };
  const rest = restPose(TABLE, 0, four);

  it("[dice.tumble#lands] is away from rest after 600 ms and at rest, face 4 up, after 1200 ms", () => {
    for (const seed of SEEDS) {
      const at600 = tumblePose(seed, 0, rest, frames(1600).find((ms) => ms >= 600) ?? 0);
      const away =
        distance(at600.position, rest.position) > 1 ||
        angleBetween(at600.rotation, rest.rotation) > 1;
      expect(away).toBe(true);
      for (const ms of frames(1600).filter((frame) => frame >= 1200)) {
        const pose = tumblePose(seed, 0, rest, ms);
        expect(distance(pose.position, rest.position)).toBeLessThan(0.01);
        expect(angleBetween(pose.rotation, rest.rotation)).toBeLessThan(0.01);
        const faceUp = rotate(pose.rotation, faceSlot(4).normal);
        expect(degrees(Math.acos(Math.min(1, dot(faceUp, UP))))).toBeLessThan(0.01);
      }
    }
  });

  it("[dice.tumble#same] gives every die the same pose for the same command at 0, 300, 600 and 900 ms", () => {
    const dice: Die[] = [
      { kind: "d6", face: 2 },
      { kind: "d6", face: 5 },
      { kind: "d6", face: 6 },
      { kind: "scatter", face: 1, heading: 1350 },
    ];
    const seed = 7;
    const poses = (): DiePose[][] =>
      [0, 300, 600, 900].map((ms) =>
        dice.map((die, i) => tumblePose(seed, i, restPose(TABLE, i, die), ms)),
      );
    const first = poses();
    const second = poses();
    first.forEach((moment, m) => {
      moment.forEach((pose, i) => {
        const other = second[m]?.[i] as DiePose;
        expect(distance(pose.position, other.position)).toBeLessThan(0.001);
        expect(angleBetween(pose.rotation, other.rotation)).toBeLessThan(0.001);
      });
    });
  });

  it("starts above the tray's south rim, 60–90 mm up", () => {
    for (const seed of SEEDS) {
      const start = tumblePose(seed, 0, rest, 0);
      expect(start.position.y).toBeCloseTo(rest.position.y - 156);
      expect(start.position.z - rest.position.z).toBeGreaterThanOrEqual(60);
      expect(start.position.z - rest.position.z).toBeLessThan(90);
      expect(Math.abs(start.position.x - rest.position.x)).toBeLessThanOrEqual(60);
    }
  });

  it("tumbles different dice of one roll differently", () => {
    const a = tumblePose(3, 0, rest, 300);
    const b = tumblePose(3, 1, rest, 300);
    expect(distance(a.position, b.position)).toBeGreaterThan(0);
  });
});
