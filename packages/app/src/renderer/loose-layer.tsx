import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { LOOSE_DIAMETER, type LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { memo, useCallback, useSyncExternalStore } from "react";
import { CircleGeometry, CylinderGeometry, MeshStandardMaterial } from "three";
import { LOOSE_CATALOG } from "#/logic/loose-catalog.ts";
import { isLooseSelected } from "#/logic/selection.ts";
import { SELECTION_COLOUR } from "./colours.ts";
import { useHills, useLooseToken, useLooseTokenIds } from "./game-store-hooks.ts";
import { groundPose } from "./ground-pose.ts";
import { looseDiscTexture, shownNumber } from "./loose-disc-art.ts";
import { STAND_RENDER_ORDER } from "./overlay.ts";
import type { SelectionStore } from "./selection-store.ts";

// req: loose.render
export const LOOSE_PREFIX = "loose:";
export const LOOSE_THICKNESS = 1;
/** How much higher each later token in the list is drawn, so stacked discs never z-fight. */
const STACK_LIFT = 0.02;
// Standing on the ground, turned so the top texture's up points north.
const DISC = new CylinderGeometry(LOOSE_DIAMETER / 2, LOOSE_DIAMETER / 2, LOOSE_THICKNESS, 64)
  .rotateY(Math.PI / 2)
  .translate(0, LOOSE_THICKNESS / 2, 0);
const discMaterials = new Map<string, MeshStandardMaterial[]>();
// req: loose.highlight
export const LOOSE_HIGHLIGHT_PREFIX = "loose-selected:";
/** How far the outline reaches outside the disc, and how high above the ground it lies. */
const HIGHLIGHT_MARGIN = 1.5;
const HIGHLIGHT_HEIGHT = 0.1;
// Drawn before the discs and stands without the depth test, as stand outlines are.
const HIGHLIGHT_RENDER_ORDER = 2;
const HIGHLIGHT_DISC = new CircleGeometry(LOOSE_DIAMETER / 2 + HIGHLIGHT_MARGIN, 64).rotateX(
  -Math.PI / 2,
);
/** The outline never takes pointer hits: they belong to the disc over it. */
const NO_RAYCAST = () => undefined;

/** The disc's side, top and bottom, shared by every disc of the same kind and number. */
function materialsOf({ kind, number }: LooseToken): MeshStandardMaterial[] {
  const key = `${kind}:${shownNumber(number)}`;
  const cached = discMaterials.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const side = new MeshStandardMaterial({ color: LOOSE_CATALOG[kind].colour });
  const top = new MeshStandardMaterial({ map: looseDiscTexture(kind, number) });
  const materials = [side, top, side];
  discMaterials.set(key, materials);
  return materials;
}

// req: loose.render, loose.drag
/** Where a token's disc is drawn: on the ground under its centre, lifted by its list index. */
export function looseDiscPose(terrain: readonly TerrainPiece[], centre: Point, index: number) {
  return groundPose(terrain, centre, 0, STACK_LIFT * index);
}

/** The name of a loose token's disc. */
export function looseDiscName(id: EntityId): string {
  return `${LOOSE_PREFIX}${id}`;
}

type DiscProps = { store: GameStore; selection: SelectionStore; id: EntityId; index: number };

// req: loose.highlight
function useIsLooseSelected(selection: SelectionStore, id: EntityId): boolean {
  const select = useCallback(() => isLooseSelected(selection.getShown(), id), [selection, id]);
  return useSyncExternalStore(selection.subscribe, select);
}

// req: loose.highlight
/** The selection-coloured ring around a selected disc: its child, so it moves with it. */
function LooseHighlight({ id }: { id: EntityId }) {
  return (
    <mesh
      name={`${LOOSE_HIGHLIGHT_PREFIX}${id}`}
      geometry={HIGHLIGHT_DISC}
      position={[0, HIGHLIGHT_HEIGHT, 0]}
      raycast={NO_RAYCAST}
      renderOrder={HIGHLIGHT_RENDER_ORDER}
    >
      <meshBasicMaterial color={SELECTION_COLOUR} depthTest={false} depthWrite={false} />
    </mesh>
  );
}

// req: loose.render, loose.highlight, loose.select
/** One loose token's disc; it subscribes to that token and its own selected flag only. */
const LooseDisc = memo(function LooseDiscView({ store, selection, id, index }: DiscProps) {
  const token = useLooseToken(store, id);
  const hills = useHills(store);
  const selected = useIsLooseSelected(selection, id);
  if (token === undefined) {
    return null;
  }
  const pose = looseDiscPose(hills, token.position, index);
  return (
    <mesh
      name={looseDiscName(id)}
      geometry={DISC}
      material={materialsOf(token)}
      position={pose.position}
      quaternion={pose.quaternion}
      renderOrder={STAND_RENDER_ORDER}
      userData={{ kind: token.kind, shown: shownNumber(token.number), index }}
    >
      {selected ? <LooseHighlight id={id} /> : null}
    </mesh>
  );
});

// req: loose.render, loose.highlight
/** Every loose token's disc, on the ground under its centre. */
export function LooseLayer({ store, selection }: { store: GameStore; selection: SelectionStore }) {
  const ids = useLooseTokenIds(store);
  return ids.map((id, index) => (
    <LooseDisc key={id} store={store} selection={selection} id={id} index={index} />
  ));
}
