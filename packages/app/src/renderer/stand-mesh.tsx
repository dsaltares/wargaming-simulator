import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo } from "react";
import { CylinderGeometry } from "three";
import { STAND_COLOUR, STAND_FRONT_COLOUR } from "./colours.ts";
import { useStand } from "./game-store-hooks.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

// req: table.render
export const STAND_HEIGHT = 3;
/** How deep the front marker reaches into the base from its front edge, in mm. */
const FRONT_MARKER_DEPTH = 2;
/** Round and oval bases share one unit-diameter cylinder, scaled to each base's plan size. */
const UNIT_CYLINDER = new CylinderGeometry(0.5, 0.5, STAND_HEIGHT, 64);
/** The rim arc that marks a round or oval base's front: a quarter turn centred on the front. */
const FRONT_ARC_START = Math.PI / 4;
const FRONT_ARC_LENGTH = Math.PI / 2;

type RectBaseProps = { id: EntityId; width: number; depth: number };

/** A box with a thin box on its front edge; front toward -z (Three's north), bottom at 0. */
function RectBase({ id, width, depth }: RectBaseProps) {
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

/**
 * A cylinder scaled to the ellipse, with an arc strip on its top face along the front rim. The
 * strip is scaled with the base, so its inner radius gives it the marker's depth at the front.
 */
function EllipseBase({ id, width, depth }: RectBaseProps) {
  const innerRadius = 0.5 - FRONT_MARKER_DEPTH / depth;
  return (
    <group scale={[width, 1, depth]}>
      <mesh geometry={UNIT_CYLINDER} position={[0, STAND_HEIGHT / 2, 0]}>
        <meshStandardMaterial color={STAND_COLOUR} />
      </mesh>
      <mesh
        name={`stand-front:${id}`}
        position={[0, STAND_HEIGHT, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[innerRadius, 0.5, 64, 1, FRONT_ARC_START, FRONT_ARC_LENGTH]} />
        {/* The strip lies on the top face: the offset keeps it drawn over the cylinder's cap. */}
        <meshStandardMaterial
          color={STAND_FRONT_COLOUR}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    </group>
  );
}

type BaseShapeProps = { id: EntityId; base: Base };

/** The base in the stand's own frame: centred on the origin, bottom at 0, front toward -z. */
function BaseShape({ id, base }: BaseShapeProps) {
  switch (base.shape) {
    case "rect":
      return <RectBase id={id} width={base.width} depth={base.depth} />;
    case "oval":
      return <EllipseBase id={id} width={base.width} depth={base.depth} />;
    case "round":
      return <EllipseBase id={id} width={base.diameter} depth={base.diameter} />;
  }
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
