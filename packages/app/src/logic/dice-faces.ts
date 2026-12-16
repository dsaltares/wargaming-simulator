import type { Face } from "@wargaming/core/model/dice.ts";
import type { Vec3 } from "./camera.ts";

/**
 * A face of a die, in die space: the cube centred on the origin with core axes (x east,
 * y north, z up). `up` lies in the face and points to the top of its label and along a
 * Scatter face's arrow.
 */
export type FaceSlot = { normal: Vec3; up: Vec3 };

// req: dice.tray
/**
 * Faces 1 to 6 of a right-handed D6, ported from tow-dice's `CUBE_SLOTS` (whose die space is
 * y up): opposite faces sum to 7, and 1, 2 and 3 meet counter-clockwise at a corner. Side
 * faces' `up` is +z, so a die resting on face 6 shows every side face upright.
 */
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
