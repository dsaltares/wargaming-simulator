import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";

export type ChangedEntities = {
  stands: ReadonlySet<EntityId>;
  terrain: ReadonlySet<EntityId>;
  looseTokens: ReadonlySet<EntityId>;
};

// req: online.interrupt
/** What a step moved, turned, changed or removed: each entity of `before` that `after` holds by another reference or not at all. */
export function changedEntities(before: GameState, after: GameState): ChangedEntities {
  return {
    stands: changedOf(before.stands, after.stands),
    terrain: changedOf(before.terrain, after.terrain),
    looseTokens: changedOf(before.looseTokens ?? [], after.looseTokens ?? []),
  };
}

export function isNothingChanged({ stands, terrain, looseTokens }: ChangedEntities): boolean {
  return stands.size === 0 && terrain.size === 0 && looseTokens.size === 0;
}

function changedOf<T extends { id: EntityId }>(
  before: readonly T[],
  after: readonly T[],
): Set<EntityId> {
  const now = new Map(after.map((entity) => [entity.id, entity]));
  return new Set(before.filter((entity) => now.get(entity.id) !== entity).map(({ id }) => id));
}
