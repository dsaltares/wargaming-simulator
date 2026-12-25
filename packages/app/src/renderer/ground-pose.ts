import type { Point } from "@wargaming/core/model/geometry.ts";
import { groundHeight, groundNormal } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { type Object3D, Quaternion, Vector3 } from "three";
import { facingToRotationY, toThree } from "./three-mapping.ts";

export type GroundPose = {
  position: [x: number, y: number, z: number];
  quaternion: [x: number, y: number, z: number, w: number];
};

const UP = new Vector3(0, 1, 0);
// Reused by every call: a drag poses each part of each stand on every frame.
const normalAxis = new Vector3();
const turn = new Quaternion();
const tilt = new Quaternion();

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
  tilt.setFromUnitVectors(UP, normalAxis.set(normal.x, normal.z, -normal.y));
  turn.setFromAxisAngle(UP, facingToRotationY(facing));
  return {
    position: toThree(centre, groundHeight(terrain, centre) + lift),
    quaternion: tilt.multiply(turn).toArray(),
  };
}

// req: ground.stands
/** Puts the object at the pose; returns whether it moved or turned. */
export function placeAt(object: Object3D, { position, quaternion }: GroundPose): boolean {
  const [x, y, z] = position;
  turn.fromArray(quaternion);
  const same =
    object.position.x === x &&
    object.position.y === y &&
    object.position.z === z &&
    object.quaternion.equals(turn);
  if (!same) {
    object.position.set(x, y, z);
    object.quaternion.copy(turn);
  }
  return !same;
}
