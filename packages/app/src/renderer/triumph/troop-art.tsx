import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { PlaneGeometry } from "three";
import type { GroundPose } from "#/renderer/ground-pose.ts";
import { STAND_RENDER_ORDER } from "#/renderer/overlay.ts";
import { planSize } from "#/renderer/stand-base.tsx";
import { useTroopTexture } from "./troop-texture-context.tsx";

// req: troop.art
export const ART_PREFIX = "stand-art:";
const UNIT_SQUARE = new PlaneGeometry(1, 1);
/** The art never takes pointer hits: they belong to the base under it. */
const NO_RAYCAST = () => undefined;

type TroopArtProps = { id: EntityId; troop: Troop; base: Base; pose: GroundPose };

// req: troop.art, troop.art-fallback
/**
 * The troop's art flat on the base's top, as wide and deep as the base, its top edge at the front
 * (-z). Like the wound pip it is the stand group's sibling; until the art is ready there is none.
 */
export function TroopArt({ id, troop, base, pose }: TroopArtProps) {
  const { texture } = useTroopTexture(troop);
  if (texture === undefined) {
    return null;
  }
  const { width, depth } = planSize(base);
  return (
    <group
      name={`${ART_PREFIX}${id}`}
      position={pose.position}
      quaternion={pose.quaternion}
      renderOrder={STAND_RENDER_ORDER}
    >
      <mesh
        geometry={UNIT_SQUARE}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[width, depth, 1]}
        raycast={NO_RAYCAST}
        renderOrder={STAND_RENDER_ORDER}
      >
        <meshStandardMaterial
          map={texture}
          transparent
          roughness={1}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    </group>
  );
}
