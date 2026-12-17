import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { memo } from "react";
import { CylinderGeometry, MeshStandardMaterial } from "three";
import { TOKEN_CATALOG } from "#/logic/token-catalog.ts";
import { TOKEN_DISC_DIAMETER, type TokenDisc, tokenRow } from "#/logic/token-row.ts";
import { useHills, useTokenUnitIds, useUnit, useUnitStands } from "./game-store-hooks.ts";
import { groundPose } from "./ground-pose.ts";
import { shownCount, tokenDiscTexture } from "./token-disc-art.ts";

// req: token.discs
export const TOKEN_PREFIX = "token:";
export const TOKEN_GROUP_PREFIX = "tokens:";
const DISC_THICKNESS = 2;
// Standing on the ground, turned so the top texture's up points along the disc's facing.
const DISC = new CylinderGeometry(
  TOKEN_DISC_DIAMETER / 2,
  TOKEN_DISC_DIAMETER / 2,
  DISC_THICKNESS,
  64,
)
  .rotateY(Math.PI / 2)
  .translate(0, DISC_THICKNESS / 2, 0);
/** Discs never take pointer hits: they go to whatever is under them. */
const NO_RAYCAST = () => undefined;
const discMaterials = new Map<string, MeshStandardMaterial[]>();

/** The disc's side, top and bottom, shared by every disc of the same kind and count. */
function materialsOf({ kind, count }: TokenDisc): MeshStandardMaterial[] {
  const key = `${kind}:${shownCount(count)}`;
  const cached = discMaterials.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const side = new MeshStandardMaterial({ color: TOKEN_CATALOG[kind].colour });
  const top = new MeshStandardMaterial({ map: tokenDiscTexture(kind, count) });
  const materials = [side, top, side];
  discMaterials.set(key, materials);
  return materials;
}

/** The name of a unit's disc of a kind. */
export function tokenDiscName(unitId: EntityId, kind: string): string {
  return `${TOKEN_PREFIX}${unitId}:${kind}`;
}

type DiscProps = { unitId: EntityId; disc: TokenDisc; store: GameStore };

// req: token.discs, token.discs-draw
function Disc({ unitId, disc, store }: DiscProps) {
  const hills = useHills(store);
  const pose = groundPose(hills, disc, disc.facing);
  return (
    <mesh
      name={tokenDiscName(unitId, disc.kind)}
      geometry={DISC}
      material={materialsOf(disc)}
      position={pose.position}
      quaternion={pose.quaternion}
      raycast={NO_RAYCAST}
      userData={{ shown: shownCount(disc.count) }}
    />
  );
}

type UnitTokensProps = { store: GameStore; unitId: EntityId };

// req: token.discs
/** One unit's discs; it subscribes to the unit and its stands only. */
const UnitTokens = memo(function UnitTokensView({ store, unitId }: UnitTokensProps) {
  const unit = useUnit(store, unitId);
  const stands = useUnitStands(store, unit);
  if (unit === undefined || stands.length !== unit.standIds.length) {
    return null;
  }
  return (
    <group name={`${TOKEN_GROUP_PREFIX}${unitId}`}>
      {tokenRow(unit, stands).map((disc) => (
        <Disc key={disc.kind} unitId={unitId} disc={disc} store={store} />
      ))}
    </group>
  );
});

// req: token.discs
/** Every unit's token discs, behind it on the table. */
export function TokenLayer({ store }: { store: GameStore }) {
  const unitIds = useTokenUnitIds(store);
  return unitIds.map((id) => <UnitTokens key={id} store={store} unitId={id} />);
}
