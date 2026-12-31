import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { groundPose } from "#/renderer/ground-pose.ts";

describe("where a stand is drawn on a hill", () => {
  it.each(["hill", "steep-hill", "wooded-hill"] as const)(
    "[ground.stands] a stand on top of a %s is upright at its height",
    (kind) => {
      const hill: TerrainPiece = {
        id: "HiLLXq8_Pw3rTz-k7Ld5A",
        kind,
        position: { x: 0, y: 0 },
        facing: 0,
        size: { type: "area", outline: "oval", width: 400, depth: 400, height: 40 },
      };

      const { position, quaternion } = groundPose([hill], { x: 0, y: 0 }, 0);

      expect(position[1]).toBeCloseTo(40, 1);
      const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(...quaternion));
      expect(up.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-6);
    },
  );
});
