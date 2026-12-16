import type { Point } from "@wargaming/core/model/geometry.ts";
import type { Camera } from "three";
import type { CameraPose, Vec3 } from "#/logic/camera.ts";
import type { Quaternion } from "#/logic/quaternion.ts";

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

/** Puts the camera at the pose's eye looking at its target (pose z is up). */
export function applyPose(camera: Camera, pose: CameraPose): void {
  camera.position.set(pose.eye.x, pose.eye.z, -pose.eye.y);
  camera.lookAt(pose.target.x, pose.target.z, -pose.target.y);
}

// req: dice.tray
/** A core point (z up) as Three coordinates. */
export function vec3ToThree({ x, y, z }: Vec3): [x: number, y: number, z: number] {
  return [x, z, -y];
}

export function vec3FromThree({ x, y, z }: Vec3): Vec3 {
  return { x, y: -z, z: y };
}

// The axis change is a proper rotation, so a quaternion's vector part maps like a point.
export function quaternionToThree(q: Quaternion): [x: number, y: number, z: number, w: number] {
  return [q.x, q.z, -q.y, q.w];
}

export function quaternionFromThree(q: Quaternion): Quaternion {
  return { x: q.x, y: -q.z, z: q.y, w: q.w };
}
