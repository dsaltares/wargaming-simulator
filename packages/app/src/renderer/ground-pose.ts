import type { Point } from "@wargaming/core/model/geometry.ts";
import { groundHeight, groundNormal } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { type Object3D, Quaternion, Vector3 } from "three";
import { facingToRotationY, toThree } from "./three-mapping.ts";

export type GroundPose = {
  position: [x: number, y: number, z: number];
  quaternion: Quaternion;
};

const UP = new Vector3(0, 1, 0);

// req: ground.stands
/**
 * Where a stand is drawn: its base's bottom centre at the ground height under its centre, turned
 * to its facing and then tilted so its up direction is the ground's normal. `lift` raises it.
 */
export function groundPose(
  terrain: readonly TerrainPiece[],
  centre: Point,
  facing: number,
  lift = 0,
): GroundPose {
  const normal = groundNormal(terrain, centre);
  const tilt = new Quaternion().setFromUnitVectors(UP, new Vector3(normal.x, normal.z, -normal.y));
  const turn = new Quaternion().setFromAxisAngle(UP, facingToRotationY(facing));
  return {
    position: toThree(centre, groundHeight(terrain, centre) + lift),
    quaternion: tilt.multiply(turn),
  };
}

// req: ground.stands
/** Puts the object at the pose; returns whether it moved or turned. */
export function placeAt(object: Object3D, { position, quaternion }: GroundPose): boolean {
  const [x, y, z] = position;
  const same =
    object.position.x === x &&
    object.position.y === y &&
    object.position.z === z &&
    object.quaternion.equals(quaternion);
  if (!same) {
    object.position.set(x, y, z);
    object.quaternion.copy(quaternion);
  }
  return !same;
}
