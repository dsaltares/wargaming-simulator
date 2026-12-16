import type { Point } from "@wargaming/core/model/geometry.ts";
import type { Camera } from "three";
import type { CameraPose } from "#/logic/camera.ts";

// req: table.render
// Core works on the table plane: x east, y north, in mm. Three's y axis is up, so core (x, y)
// at height h is Three (x, h, -y), and 1 Three unit is 1 mm.

export function toThree(point: Point, height = 0): [x: number, y: number, z: number] {
  return [point.x, height, -point.y];
}

/** Facing in tenths of a degree (0 north, 900 east) as a rotation about Three's y axis. */
export function facingToRotationY(facing: number): number {
  return -(facing / 10) * (Math.PI / 180);
}

// req: camera.model
/** Puts the camera at the pose's eye looking at its target, the pose's up at the screen's top. */
export function applyPose(camera: Camera, pose: CameraPose): void {
  camera.position.set(pose.eye.x, pose.eye.z, -pose.eye.y);
  camera.up.set(pose.up.x, pose.up.z, -pose.up.y);
  camera.lookAt(pose.target.x, pose.target.z, -pose.target.y);
}
