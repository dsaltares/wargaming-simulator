import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { LOOSE_DIAMETER, type LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { memo } from "react";
import { CylinderGeometry, MeshStandardMaterial } from "three";
import { LOOSE_CATALOG } from "#/logic/loose-catalog.ts";
import { useHills, useLooseToken, useLooseTokenIds } from "./game-store-hooks.ts";
import { groundPose } from "./ground-pose.ts";
import { looseDiscTexture, shownNumber } from "./loose-disc-art.ts";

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

/** The name of a loose token's disc. */
export function looseDiscName(id: EntityId): string {
  return `${LOOSE_PREFIX}${id}`;
}

type DiscProps = { store: GameStore; id: EntityId; index: number };

// req: loose.render
/** One loose token's disc; it subscribes to that token only. */
const LooseDisc = memo(function LooseDiscView({ store, id, index }: DiscProps) {
  const token = useLooseToken(store, id);
  const hills = useHills(store);
  if (token === undefined) {
    return null;
  }
  const pose = groundPose(hills, token.position, 0, STACK_LIFT * index);
  return (
    <mesh
      name={looseDiscName(id)}
      geometry={DISC}
      material={materialsOf(token)}
      position={pose.position}
      quaternion={pose.quaternion}
      userData={{ kind: token.kind, shown: shownNumber(token.number) }}
    />
  );
});

// req: loose.render
/** Every loose token's disc, on the ground under its centre. */
export function LooseLayer({ store }: { store: GameStore }) {
  const ids = useLooseTokenIds(store);
  return ids.map((id, index) => <LooseDisc key={id} store={store} id={id} index={index} />);
}
