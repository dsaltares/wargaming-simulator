import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo } from "react";
import { STAND_COLOUR, STAND_FRONT_COLOUR } from "./colours.ts";
import { useStand } from "./game-store-hooks.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

// req: table.render
export const STAND_HEIGHT = 3;
/** How deep the front marker reaches into the base from its front edge, in mm. */
const FRONT_MARKER_DEPTH = 2;

type BaseShapeProps = { id: EntityId; base: Base };

/** The base's width across the front and depth front to back; round and oval are boxes for now. */
function planSize(base: Base): { width: number; depth: number } {
  switch (base.shape) {
    case "rect":
    case "oval":
      return { width: base.width, depth: base.depth };
    case "round":
      return { width: base.diameter, depth: base.diameter };
  }
}

/**
 * The base in the stand's own frame: centred on the origin, bottom at 0, front toward -z (Three's
 * north). The body and the front strip split the footprint between them.
 */
function BaseShape({ id, base }: BaseShapeProps) {
  const { width, depth } = planSize(base);
  const body = depth - FRONT_MARKER_DEPTH;
  return (
    <>
      <mesh position={[0, STAND_HEIGHT / 2, FRONT_MARKER_DEPTH / 2]}>
        <boxGeometry args={[width, STAND_HEIGHT, body]} />
        <meshStandardMaterial color={STAND_COLOUR} />
      </mesh>
      <mesh name={`stand-front:${id}`} position={[0, STAND_HEIGHT / 2, -body / 2]}>
        <boxGeometry args={[width, STAND_HEIGHT, FRONT_MARKER_DEPTH]} />
        <meshStandardMaterial color={STAND_FRONT_COLOUR} />
      </mesh>
    </>
  );
}

type StandMeshProps = { store: GameStore; id: EntityId };

// req: table.render
/**
 * One stand: the `stand:<id>` group sits at the stand's centre on the table plane, turned to its
 * facing. It subscribes to its own slice of the state, so moving it re-renders only this.
 */
export const StandMesh = memo(function StandView({ store, id }: StandMeshProps) {
  const stand = useStand(store, id);
  if (stand === undefined) {
    return null;
  }
  return (
    <group
      name={`stand:${stand.id}`}
      position={toThree(stand.position)}
      rotation={[0, facingToRotationY(stand.facing), 0]}
    >
      <BaseShape id={stand.id} base={stand.base} />
    </group>
  );
});
