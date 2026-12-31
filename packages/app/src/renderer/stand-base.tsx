import type { Base } from "@wargaming/core/model/base.ts";
import type { ReactNode } from "react";
import { CylinderGeometry, type Mesh } from "three";

// req: table.render
export const STAND_HEIGHT = 3;
/** How deep the front marker reaches into the base from its front edge, in mm. */
const FRONT_MARKER_DEPTH = 2;
const UNIT_CYLINDER = new CylinderGeometry(0.5, 0.5, STAND_HEIGHT, 64);
/** The rim arc that marks a round or oval base's front: a quarter turn centred on the front. */
const FRONT_ARC_START = Math.PI / 4;
const FRONT_ARC_LENGTH = Math.PI / 2;

/** The material of one part of a base: the body, or the front marker (`front`). */
export type BaseMaterialProps = {
  front: boolean;
  /** Set for the front strip lying on a round or oval base's top face. */
  onTop: boolean;
};

/** How a base is drawn: its parts' material, its front marker's name and its pointer hits. */
export type BaseLook = {
  material: (part: BaseMaterialProps) => ReactNode;
  /** The front marker's object name; empty leaves it unnamed. */
  frontName: string;
  raycast?: Mesh["raycast"];
  /** The draw order of the base's inner group, which would otherwise reset its parent's. */
  renderOrder?: number;
  /** Whether the base casts and receives the sun's shadows. */
  shadows?: boolean;
};

type PlanSizeProps = { width: number; depth: number; look: BaseLook };

// req: light.shadow-follow
/** The props every part of the base shares: its pointer hits and its shadows. */
function hits({ raycast, shadows }: BaseLook) {
  const shading = shadows === true ? { castShadow: true, receiveShadow: true } : {};
  return raycast === undefined ? shading : { ...shading, raycast };
}

/** A box with a thin box on its front edge; front toward -z (Three's north), bottom at 0. */
function RectBase({ width, depth, look }: PlanSizeProps) {
  const { material, frontName } = look;
  const body = depth - FRONT_MARKER_DEPTH;
  return (
    <>
      <mesh position={[0, STAND_HEIGHT / 2, FRONT_MARKER_DEPTH / 2]} {...hits(look)}>
        <boxGeometry args={[width, STAND_HEIGHT, body]} />
        {material({ front: false, onTop: false })}
      </mesh>
      <mesh name={frontName} position={[0, STAND_HEIGHT / 2, -body / 2]} {...hits(look)}>
        <boxGeometry args={[width, STAND_HEIGHT, FRONT_MARKER_DEPTH]} />
        {material({ front: true, onTop: false })}
      </mesh>
    </>
  );
}

/**
 * A cylinder scaled to the ellipse, with an arc strip on its top face along the front rim. The
 * strip is scaled with the base, so its inner radius gives it the marker's depth at the front.
 */
function EllipseBase({ width, depth, look }: PlanSizeProps) {
  const { material, frontName } = look;
  const innerRadius = Math.max(0, 0.5 - FRONT_MARKER_DEPTH / depth);
  return (
    <group scale={[width, 1, depth]} renderOrder={look.renderOrder ?? 0}>
      <mesh geometry={UNIT_CYLINDER} position={[0, STAND_HEIGHT / 2, 0]} {...hits(look)}>
        {material({ front: false, onTop: false })}
      </mesh>
      <mesh
        name={frontName}
        position={[0, STAND_HEIGHT, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        {...hits(look)}
      >
        <ringGeometry args={[innerRadius, 0.5, 64, 1, FRONT_ARC_START, FRONT_ARC_LENGTH]} />
        {material({ front: true, onTop: true })}
      </mesh>
    </group>
  );
}

// req: table.render, drag.ghost
/** The base in the stand's own frame: centred on the origin, bottom at 0, front toward -z. */
export function BaseShape({ base, look }: { base: Base; look: BaseLook }) {
  switch (base.shape) {
    case "rect":
      return <RectBase width={base.width} depth={base.depth} look={look} />;
    case "oval":
      return <EllipseBase width={base.width} depth={base.depth} look={look} />;
    case "round":
      return <EllipseBase width={base.diameter} depth={base.diameter} look={look} />;
  }
}

/** The base's plan size: width across the front, depth toward it. */
export function planSize(base: Base): { width: number; depth: number } {
  return base.shape === "round" ? { width: base.diameter, depth: base.diameter } : base;
}
