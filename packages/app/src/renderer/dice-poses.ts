import type { Object3D } from "three";
import type { DiePose } from "#/logic/dice-tray.ts";
import { DICE_GROUP_NAME, DIE_PREFIX } from "./die-mesh.tsx";
import type { FrameEdge } from "./frame-loop.tsx";
import { quaternionToThree, toThree } from "./three-mapping.ts";

/** Where die `i` of the latest roll is drawn now, in core coordinates; undefined with no such die. */
export type DicePoseSource = (index: number) => DiePose | undefined;

export function dieIndex(object: Object3D): number {
  return Number(object.name.slice(DIE_PREFIX.length));
}

// req: dice.tray, dice.tumble
/** Each frame, puts every `die:<i>` mesh at the pose the source gives it. */
export function attachDicePoses(scene: Object3D, poses: DicePoseSource): FrameEdge {
  return {
    update() {
      const dice = scene.getObjectByName(DICE_GROUP_NAME)?.children ?? [];
      for (const die of dice) {
        const pose = poses(dieIndex(die));
        if (pose !== undefined) {
          die.position.set(...toThree(pose.position, pose.position.z));
          die.quaternion.set(...quaternionToThree(pose.rotation));
        }
      }
    },
  };
}
