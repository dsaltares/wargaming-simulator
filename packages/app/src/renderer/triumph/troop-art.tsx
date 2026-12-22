import type { Base } from "@wargaming/core/model/base.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { PlaneGeometry } from "three";
import type { GroundPose } from "#/renderer/ground-pose.ts";
import { STAND_RENDER_ORDER } from "#/renderer/overlay.ts";
import { planSize } from "#/renderer/stand-base.tsx";
import { useStandArtTexture } from "./troop-texture-context.tsx";
import type { StandArt } from "./troop-textures.ts";

// req: troop.art, camp.art
export const ART_PREFIX = "stand-art:";
const UNIT_SQUARE = new PlaneGeometry(1, 1);
/** The art never takes pointer hits: they belong to the base under it. */
const NO_RAYCAST = () => undefined;

// req: troop.art, camp.art
/** The art a stand shows: its troop's, its camp's, or none. */
export function standArt(stand: Stand): StandArt | undefined {
  if (stand.troop !== undefined) {
    return { kind: "troop", troop: stand.troop };
  }
  return stand.camp === undefined ? undefined : { kind: "camp", camp: stand.camp };
}

// req: troop.art, camp.art
/** A troop's art covers its whole base; a camp's is the largest square that fits it. */
function artSize(art: StandArt, base: Base): { width: number; depth: number } {
  const size = planSize(base);
  if (art.kind === "troop") {
    return size;
  }
  const side = Math.min(size.width, size.depth);
  return { width: side, depth: side };
}

type StandArtMeshProps = { id: EntityId; art: StandArt; base: Base; pose: GroundPose };

// req: troop.art, troop.art-fallback, camp.art
/**
 * The art flat on the base's top, centred, its top edge at the front (-z). Like the wound pip it
 * is the stand group's sibling; until the art is ready there is none.
 */
export function StandArtMesh({ id, art, base, pose }: StandArtMeshProps) {
  const { texture } = useStandArtTexture(art);
  if (texture === undefined) {
    return null;
  }
  const { width, depth } = artSize(art, base);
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
