import { CylinderGeometry, SphereGeometry } from "three";
import { HANDLE_REACH } from "#/logic/rotate.ts";
import { SELECTION_COLOUR } from "./colours.ts";
import { OVERLAY_RENDER_ORDER } from "./overlay.ts";

// req: rotate.handle
export const ROTATE_HANDLE_NAME = "rotate-handle";
// req: wheel.handles
/** The wheel handles, named by the rear corner they sit behind: left, then right. */
export const WHEEL_HANDLE_NAMES = ["wheel-handle:left", "wheel-handle:right"] as const;
// req: terrain-turn.handle
export const TERRAIN_ROTATE_HANDLE_NAME = "terrain-rotate-handle";
/** How high above the table the handle's centre is, in mm. */
export const HANDLE_HEIGHT = 3;
/** How far from the handle's centre a pointer ray still grabs it, in mm. */
export const HANDLE_HIT_RADIUS = 6;
const SPHERE = new SphereGeometry(2, 24, 16);
/** The stem runs back from the sphere to the base's front: 1 mm thick, along the facing. */
const STEM = new CylinderGeometry(0.5, 0.5, HANDLE_REACH, 12);
/** Hits are tested against the hit radius, never against the meshes. */
const NO_RAYCAST = () => undefined;

// req: rotate.handle, terrain.render, terrain-turn.handle
/**
 * A rotate handle, in its own frame: the sphere at the origin and the stem toward what it turns
 * (+z, since the front is -z). Its rotate controller places, turns and shows it every frame.
 */
export function RotateHandle({ name }: { name: string }) {
  return (
    <group name={name} visible={false} renderOrder={OVERLAY_RENDER_ORDER}>
      <mesh geometry={SPHERE} raycast={NO_RAYCAST}>
        <meshBasicMaterial color={SELECTION_COLOUR} depthTest={false} />
      </mesh>
      <mesh
        geometry={STEM}
        position={[0, 0, HANDLE_REACH / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={NO_RAYCAST}
      >
        <meshBasicMaterial color={SELECTION_COLOUR} depthTest={false} />
      </mesh>
    </group>
  );
}
