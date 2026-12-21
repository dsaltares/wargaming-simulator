import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo, useCallback, useSyncExternalStore } from "react";
import { CircleGeometry, CylinderGeometry, PlaneGeometry, type Texture } from "three";
import {
  COVER_COLOUR,
  FOCUS_COLOUR,
  SELECTION_COLOUR,
  STAND_COLOUR,
  STAND_FRONT_COLOUR,
  WARNING_COLOUR,
  WOUND_COLOUR,
} from "./colours.ts";
import { type CoveredStore, useIsCovered } from "./covered-store.ts";
import { useFlatTexture } from "./flat-textures.ts";
import { useHills, useIsWarned, useStand } from "./game-store-hooks.ts";
import { type GroundPose, groundPose } from "./ground-pose.ts";
import type { HoverStore } from "./hover-store.ts";
import { STAND_RENDER_ORDER } from "./overlay.ts";
import type { SelectionStore } from "./selection-store.ts";
import { useIsSelected } from "./selection-store-hooks.ts";
import { type BaseMaterialProps, BaseShape, planSize, STAND_HEIGHT } from "./stand-base.tsx";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { type TokensStore, useIsFocused } from "./tokens-store.ts";
import { woundsTexture } from "./wound-pip-art.ts";

// req: table.render
export const STAND_PREFIX = "stand:";
export const HIGHLIGHT_PREFIX = "stand-selected:";
export const WARNING_PREFIX = "stand-warning:";
export const SWAP_TARGET_PREFIX = "stand-swap-target:";
// req: token.pips
export const WOUNDS_PREFIX = "stand-wounds:";
// req: token.panel-focus
export const FOCUS_PREFIX = "stand-focus:";
// req: loose.cover-outline
export const COVERED_PREFIX = "stand-covered:";
// req: select.highlight
/** How far the highlight reaches outside the base, and how high above the ground it lies. */
const HIGHLIGHT_MARGIN = 1.5;
const HIGHLIGHT_HEIGHT = 0.1;
// req: ground.stands
/** Everything drawn at a stand's place, and its lift: a drag or turn preview moves them together. */
export const DRAWN_PARTS: readonly { prefix: string; lift: number }[] = [
  { prefix: STAND_PREFIX, lift: 0 },
  { prefix: HIGHLIGHT_PREFIX, lift: HIGHLIGHT_HEIGHT },
  { prefix: WARNING_PREFIX, lift: HIGHLIGHT_HEIGHT },
  { prefix: SWAP_TARGET_PREFIX, lift: HIGHLIGHT_HEIGHT },
  { prefix: FOCUS_PREFIX, lift: HIGHLIGHT_HEIGHT },
  { prefix: COVERED_PREFIX, lift: HIGHLIGHT_HEIGHT },
  { prefix: WOUNDS_PREFIX, lift: STAND_HEIGHT },
];
// req: unit.coherency-warning
const WARNING_MARGIN = 3.5;
// req: drag.swap
const SWAP_TARGET_MARGIN = 0.75;
const UNIT_SQUARE = new PlaneGeometry(1, 1);
const UNIT_DISC = new CircleGeometry(0.5, 64);
/** The highlight never takes pointer hits: they belong to the stand under it. */
const NO_RAYCAST = () => undefined;
// req: token.pips
const PIP_DIAMETER = 12;
const PIP_THICKNESS = 0.5;
const PIP_SIDE = new CylinderGeometry(
  PIP_DIAMETER / 2,
  PIP_DIAMETER / 2,
  PIP_THICKNESS,
  64,
  1,
  true,
);

// req: table.render
/** A stand's parts in their own colours; the offset keeps the front strip over the base's cap. */
function standMaterial({ front, onTop }: BaseMaterialProps, colour = STAND_COLOUR) {
  return (
    <meshStandardMaterial
      color={front ? STAND_FRONT_COLOUR : colour}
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

// req: token.panel-focus
// The widest ring, drawn after the table but before the warning, so the other rings show inside it.
const FOCUS: OutlineStyle = {
  prefix: FOCUS_PREFIX,
  margin: 5.5,
  colour: FOCUS_COLOUR,
  renderOrder: 0.5,
};

// req: loose.cover-outline
// Between the focus ring and the warning, so the warning, highlight and swap rings show inside it.
const COVERED: OutlineStyle = {
  prefix: COVERED_PREFIX,
  margin: 4.5,
  colour: COVER_COLOUR,
  renderOrder: 0.75,
};

type OutlineProps = {
  id: EntityId;
  base: Base;
  pose: GroundPose;
  visible: boolean;
  style: OutlineStyle;
};

// req: select.highlight, unit.coherency-warning, ground.stands
/**
 * A flat outline of the base, the same shape scaled `margin` mm out, lying just above the ground.
 * It is the stand group's sibling, so the stand's own bounds stay the base's. It skips the depth
 * test, so a hill doesn't hide it, and is drawn before the stands, which cover its middle.
 */
function Outline({ id, base, pose, visible, style }: OutlineProps) {
  const { width, depth } = planSize(base);
  return (
    <group
      name={`${style.prefix}${id}`}
      position={pose.position}
      quaternion={pose.quaternion}
      visible={visible}
      renderOrder={style.renderOrder}
    >
      <mesh
        geometry={base.shape === "rect" ? UNIT_SQUARE : UNIT_DISC}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[width + 2 * style.margin, depth + 2 * style.margin, 1]}
        raycast={NO_RAYCAST}
        renderOrder={style.renderOrder}
      >
        <meshBasicMaterial color={style.colour} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

type WoundPipProps = { id: EntityId; wounds: number; pose: GroundPose };

// req: token.pips
/**
 * A red disc on the base's top at its centre, the number of wounds on its face. Like the
 * outlines it is the stand group's sibling, posed on the base's top; it never takes pointer hits.
 */
function WoundPip({ id, wounds, pose }: WoundPipProps) {
  return (
    <group
      name={`${WOUNDS_PREFIX}${id}`}
      position={pose.position}
      quaternion={pose.quaternion}
      userData={{ shown: String(wounds) }}
    >
      <mesh geometry={PIP_SIDE} position={[0, PIP_THICKNESS / 2, 0]} raycast={NO_RAYCAST}>
        <meshStandardMaterial color={WOUND_COLOUR} />
      </mesh>
      <mesh
        geometry={UNIT_DISC}
        position={[0, PIP_THICKNESS, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[PIP_DIAMETER, PIP_DIAMETER, 1]}
        raycast={NO_RAYCAST}
      >
        <meshStandardMaterial map={woundsTexture(wounds)} />
      </mesh>
    </group>
  );
}

// Prototype: a game pack's art for the stand, lying on the base's top with its top edge at the front.
function Flat({ base, texture }: { base: Base; texture: Texture }) {
  const { width, depth } = planSize(base);
  return (
    <mesh
      geometry={UNIT_SQUARE}
      position={[0, STAND_HEIGHT, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[width, depth, 1]}
      raycast={NO_RAYCAST}
      renderOrder={STAND_RENDER_ORDER}
    >
      <meshStandardMaterial
        map={texture}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

type StandMeshProps = {
  store: GameStore;
  selection: SelectionStore;
  hover: HoverStore;
  tokens: TokensStore;
  covered: CoveredStore;
  id: EntityId;
};

// req: drag.swap
function useIsSwapTarget(hover: HoverStore, id: EntityId): boolean {
  const select = useCallback(() => hover.getSwapTarget() === id, [hover, id]);
  return useSyncExternalStore(hover.subscribe, select);
}

// req: table.render, select.highlight, unit.coherency-warning, drag.swap, ground.stands, token.pips
// req: token.panel-focus, loose.cover-outline
/**
 * One stand: the `stand:<id>` group sits at the stand's centre on the ground, turned to its
 * facing and tilted to the ground. It subscribes to its own slice of the state and to the hills,
 * so moving it re-renders only this.
 */
export const StandMesh = memo(function StandView(props: StandMeshProps) {
  const { store, selection, hover, tokens, covered, id } = props;
  const stand = useStand(store, id);
  const selected = useIsSelected(selection, store, id);
  const warned = useIsWarned(store, id);
  const swapTarget = useIsSwapTarget(hover, id);
  const focused = useIsFocused(tokens, id);
  const isCovered = useIsCovered(covered, id);
  const theme = useSyncExternalStore(subscribeToHtmlTheme, htmlTheme);
  const hills = useHills(store);
  const flat = useFlatTexture(stand?.look);
  if (stand === undefined) {
    return null;
  }
  const pose = groundPose(hills, stand.position, stand.facing);
  const outlinePose = groundPose(hills, stand.position, stand.facing, HIGHLIGHT_HEIGHT);
  return (
    <>
      <group
        name={`${STAND_PREFIX}${stand.id}`}
        position={pose.position}
        quaternion={pose.quaternion}
        renderOrder={STAND_RENDER_ORDER}
      >
        <BaseShape
          base={stand.base}
          look={{
            material: (part) => standMaterial(part, stand.look?.colour),
            frontName: `stand-front:${stand.id}`,
            renderOrder: STAND_RENDER_ORDER,
          }}
        />
        {flat === undefined ? null : <Flat base={stand.base} texture={flat} />}
      </group>
      <Outline
        id={stand.id}
        base={stand.base}
        pose={outlinePose}
        visible={warned}
        style={{ ...WARNING, colour: WARNING_COLOUR[theme] }}
      />
      <Outline
        id={stand.id}
        base={stand.base}
        pose={outlinePose}
        visible={selected}
        style={{ ...HIGHLIGHT, colour: SELECTION_COLOUR }}
      />
      <Outline
        id={stand.id}
        base={stand.base}
        pose={outlinePose}
        visible={swapTarget}
        style={SWAP_TARGET}
      />
      {focused ? (
        <Outline id={stand.id} base={stand.base} pose={outlinePose} visible style={FOCUS} />
      ) : null}
      {isCovered ? (
        <Outline id={stand.id} base={stand.base} pose={outlinePose} visible style={COVERED} />
      ) : null}
      {stand.wounds === undefined ? null : (
        <WoundPip
          id={stand.id}
          wounds={stand.wounds}
          pose={groundPose(hills, stand.position, stand.facing, STAND_HEIGHT)}
        />
      )}
    </>
  );
});
