import { z } from "zod";
import { type Footprint, footprint } from "./footprint.ts";
import type { GameState, Stand } from "./game-state.ts";
import { PointSchema } from "./geometry.ts";
import { type EntityId, EntityIdSchema } from "./ids.ts";
import { boundingRadius, footprintsOverlap } from "./overlap.ts";

// req: loose.kinds
export const LOOSE_KINDS = [
  "objective",
  "marker",
  "blast",
  "fire",
  "smoke",
  "spell",
  "poison",
  "rubble",
] as const;
export const LooseKindSchema = z.enum(LOOSE_KINDS);
export type LooseKind = z.infer<typeof LooseKindSchema>;

// req: loose.kinds
export const AREA_KINDS: ReadonlySet<LooseKind> = new Set([
  "blast",
  "fire",
  "smoke",
  "spell",
  "poison",
  "rubble",
]);

// req: loose.token
export const LOOSE_DIAMETER = 40;
export const MAX_LOOSE_NUMBER = 99;

// req: loose.token
export const LooseTokenSchema = z.strictObject({
  id: EntityIdSchema,
  kind: LooseKindSchema,
  position: PointSchema,
  number: z.int().min(1).max(MAX_LOOSE_NUMBER).optional(),
});
export type LooseToken = z.infer<typeof LooseTokenSchema>;

// req: loose.state
export const LooseTokensSchema = z.array(LooseTokenSchema).min(1);

// req: loose.state
export function withLooseTokens(state: GameState, looseTokens: readonly LooseToken[]): GameState {
  const { looseTokens: _old, ...rest } = state;
  return looseTokens.length > 0 ? { ...rest, looseTokens: [...looseTokens] } : rest;
}

// req: loose.cover
export function looseFootprint(token: LooseToken): Footprint {
  return { kind: "circle", centre: token.position, r: LOOSE_DIAMETER / 2 };
}

// req: loose.cover
export function coveringTokens(state: GameState, stand: Stand): LooseToken[] {
  return (state.looseTokens ?? []).filter((token) => covers(token, stand));
}

// req: loose.cover
export function coveredStandIds(state: GameState): ReadonlySet<EntityId> {
  const areaTokens = (state.looseTokens ?? []).filter(({ kind }) => AREA_KINDS.has(kind));
  const covered = state.stands.filter((stand) => areaTokens.some((token) => covers(token, stand)));
  return new Set(covered.map(({ id }) => id));
}

function covers(token: LooseToken, stand: Stand): boolean {
  if (!AREA_KINDS.has(token.kind)) {
    return false;
  }
  const reach = boundingRadius(stand.base) + LOOSE_DIAMETER / 2;
  const dx = token.position.x - stand.position.x;
  const dy = token.position.y - stand.position.y;
  if (dx * dx + dy * dy > reach * reach) {
    return false;
  }
  return footprintsOverlap(looseFootprint(token), footprint(stand));
}
