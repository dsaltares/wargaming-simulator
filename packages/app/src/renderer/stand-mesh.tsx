import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo, useCallback, useSyncExternalStore } from "react";
import { CircleGeometry, CylinderGeometry, PlaneGeometry } from "three";
import { SELECTION_COLOUR, STAND_COLOUR, STAND_FRONT_COLOUR, WARNING_COLOUR } from "./colours.ts";
import { useIsWarned, useStand } from "./game-store-hooks.ts";
import type { HoverStore } from "./hover-store.ts";
import type { SelectionStore } from "./selection-store.ts";
import { useIsSelected } from "./selection-store-hooks.ts";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

// req: table.render
export const STAND_HEIGHT = 3;
export const STAND_PREFIX = "stand:";
export const HIGHLIGHT_PREFIX = "stand-selected:";
export const WARNING_PREFIX = "stand-warning:";
export const SWAP_TARGET_PREFIX = "stand-swap-target:";
/** Everything drawn at a stand's place: a drag or turn preview moves them together. */
export const DRAWN_PREFIXES = [STAND_PREFIX, HIGHLIGHT_PREFIX, WARNING_PREFIX, SWAP_TARGET_PREFIX];
/** How deep the front marker reaches into the base from its front edge, in mm. */
const FRONT_MARKER_DEPTH = 2;
const UNIT_CYLINDER = new CylinderGeometry(0.5, 0.5, STAND_HEIGHT, 64);
/** The rim arc that marks a round or oval base's front: a quarter turn centred on the front. */
const FRONT_ARC_START = Math.PI / 4;
const FRONT_ARC_LENGTH = Math.PI / 2;
// req: select.highlight
/** How far the highlight reaches outside the base, and how high above the table it lies. */
const HIGHLIGHT_MARGIN = 1.5;
const HIGHLIGHT_HEIGHT = 0.1;
// req: unit.coherency-warning
const WARNING_MARGIN = 3.5;
// req: drag.swap
const SWAP_TARGET_MARGIN = 0.75;
const UNIT_SQUARE = new PlaneGeometry(1, 1);
const UNIT_DISC = new CircleGeometry(0.5, 64);
/** The highlight never takes pointer hits: they belong to the stand under it. */
const NO_RAYCAST = () => undefined;

type PlanSizeProps = { id: EntityId; width: number; depth: number };

/** A box with a thin box on its front edge; front toward -z (Three's north), bottom at 0. */
function RectBase({ id, width, depth }: PlanSizeProps) {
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
function EllipseBase({ id, width, depth }: PlanSizeProps) {
  const innerRadius = Math.max(0, 0.5 - FRONT_MARKER_DEPTH / depth);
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

/** The base's plan size: width across the front, depth toward it. */
function planSize(base: Base): { width: number; depth: number } {
  return base.shape === "round" ? { width: base.diameter, depth: base.diameter } : base;
}

type OutlineStyle = { prefix: string; margin: number; colour: string; renderOrder: number };

// req: select.highlight
const HIGHLIGHT: Omit<OutlineStyle, "colour"> = {
  prefix: HIGHLIGHT_PREFIX,
  margin: HIGHLIGHT_MARGIN,
  renderOrder: 2,
};
// req: unit.coherency-warning
// Wider than the highlight and drawn before it, so a selected warned stand shows both rings.
const WARNING: Omit<OutlineStyle, "colour"> = {
  prefix: WARNING_PREFIX,
  margin: WARNING_MARGIN,
  renderOrder: 1,
};

// req: drag.swap
// Thinner than the highlight and drawn over it, so it differs from both other outlines.
const SWAP_TARGET: OutlineStyle = {
  prefix: SWAP_TARGET_PREFIX,
  margin: SWAP_TARGET_MARGIN,
  colour: SELECTION_COLOUR,
  renderOrder: 3,
};

type OutlineProps = {
  id: EntityId;
  base: Base;
  position: ReturnType<typeof toThree>;
  rotationY: number;
  visible: boolean;
  style: OutlineStyle;
};

// req: select.highlight, unit.coherency-warning
/**
 * A flat outline of the base, the same shape scaled `margin` mm out, lying just above the table.
 * It is the stand group's sibling, so the stand's own bounds stay the base's.
 */
function Outline({ id, base, position, rotationY, visible, style }: OutlineProps) {
  const { width, depth } = planSize(base);
  const [x, , z] = position;
  return (
    <group
      name={`${style.prefix}${id}`}
      position={[x, HIGHLIGHT_HEIGHT, z]}
      rotation={[0, rotationY, 0]}
      visible={visible}
    >
      <mesh
        geometry={base.shape === "rect" ? UNIT_SQUARE : UNIT_DISC}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[width + 2 * style.margin, depth + 2 * style.margin, 1]}
        raycast={NO_RAYCAST}
        renderOrder={style.renderOrder}
      >
        {/* Just above the table: the offset keeps it drawn over the table at any distance. */}
        <meshBasicMaterial
          color={style.colour}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    </group>
  );
}

type StandMeshProps = {
  store: GameStore;
  selection: SelectionStore;
  hover: HoverStore;
  id: EntityId;
};

// req: drag.swap
function useIsSwapTarget(hover: HoverStore, id: EntityId): boolean {
  const select = useCallback(() => hover.getSwapTarget() === id, [hover, id]);
  return useSyncExternalStore(hover.subscribe, select);
}

// req: table.render, select.highlight, unit.coherency-warning, drag.swap
/**
 * One stand: the `stand:<id>` group sits at the stand's centre on the table plane, turned to its
 * facing. It subscribes to its own slice of the state, so moving it re-renders only this.
 */
export const StandMesh = memo(function StandView({ store, selection, hover, id }: StandMeshProps) {
  const stand = useStand(store, id);
  const selected = useIsSelected(selection, store, id);
  const warned = useIsWarned(store, id);
  const swapTarget = useIsSwapTarget(hover, id);
  const theme = useSyncExternalStore(subscribeToHtmlTheme, htmlTheme);
  if (stand === undefined) {
    return null;
  }
  const position = toThree(stand.position);
  const rotationY = facingToRotationY(stand.facing);
  return (
    <>
      <group name={`${STAND_PREFIX}${stand.id}`} position={position} rotation={[0, rotationY, 0]}>
        <BaseShape id={stand.id} base={stand.base} />
      </group>
      <Outline
        id={stand.id}
        base={stand.base}
        position={position}
        rotationY={rotationY}
        visible={warned}
        style={{ ...WARNING, colour: WARNING_COLOUR[theme] }}
      />
      <Outline
        id={stand.id}
        base={stand.base}
        position={position}
        rotationY={rotationY}
        visible={selected}
        style={{ ...HIGHLIGHT, colour: SELECTION_COLOUR }}
      />
      <Outline
        id={stand.id}
        base={stand.base}
        position={position}
        rotationY={rotationY}
        visible={swapTarget}
        style={SWAP_TARGET}
      />
    </>
  );
});
