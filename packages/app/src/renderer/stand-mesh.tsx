import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo, useCallback, useSyncExternalStore } from "react";
import { CircleGeometry, PlaneGeometry } from "three";
import { SELECTION_COLOUR, STAND_COLOUR, STAND_FRONT_COLOUR, WARNING_COLOUR } from "./colours.ts";
import { useIsWarned, useStand } from "./game-store-hooks.ts";
import type { HoverStore } from "./hover-store.ts";
import type { SelectionStore } from "./selection-store.ts";
import { useIsSelected } from "./selection-store-hooks.ts";
import { type BaseMaterialProps, BaseShape, planSize } from "./stand-base.tsx";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

// req: table.render
export const STAND_PREFIX = "stand:";
export const HIGHLIGHT_PREFIX = "stand-selected:";
export const WARNING_PREFIX = "stand-warning:";
export const SWAP_TARGET_PREFIX = "stand-swap-target:";
/** Everything drawn at a stand's place: a drag or turn preview moves them together. */
export const DRAWN_PREFIXES = [STAND_PREFIX, HIGHLIGHT_PREFIX, WARNING_PREFIX, SWAP_TARGET_PREFIX];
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

// req: table.render
/** A stand's parts in their own colours; the offset keeps the front strip over the base's cap. */
function standMaterial({ front, onTop }: BaseMaterialProps) {
  return (
    <meshStandardMaterial
      color={front ? STAND_FRONT_COLOUR : STAND_COLOUR}
      polygonOffset={onTop}
      polygonOffsetFactor={-1}
      polygonOffsetUnits={-1}
    />
  );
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
        <BaseShape
          base={stand.base}
          look={{ material: standMaterial, frontName: `stand-front:${stand.id}` }}
        />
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
