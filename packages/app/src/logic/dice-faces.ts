import type { Face } from "@wargaming/core/model/dice.ts";
import type { Vec3 } from "./camera.ts";

/** A face in die space (core axes); `up` is the label's top and a Scatter arrow's direction. */
export type FaceSlot = { normal: Vec3; up: Vec3 };

// req: dice.tray
// Faces 1 to 6, ported from tow-dice's `CUBE_SLOTS` with its y-up die space turned to z up.
export const DIE_FACES: readonly FaceSlot[] = [
  { normal: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 } },
  { normal: { x: 0, y: -1, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: -1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: 0, y: 0, z: -1 }, up: { x: 0, y: -1, z: 0 } },
];

export function faceSlot(face: Face): FaceSlot {
  const slot = DIE_FACES[face - 1];
  if (!slot) {
    throw new Error(`A die has no face ${face}`);
  }
  return slot;
}
